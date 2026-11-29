import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { saveRetrospective } from '../db/retrospectives';
import type { Facts } from '../domain/facts';
import type { PeriodRef } from '../domain/periods';
import { hasModel, modelPath } from '../native/files';
import type { Output } from '../retro/check';
import type { KeyedFacts, Names } from '../retro/keys';
import { forgetSystemSessions, llamaNarrator } from '../retro/llama';
import { APP_MODELS, DEFAULT_MODEL_ID } from '../retro/models';
import { type Generate, type NarrateResult, narrate } from '../retro/narrate';
import { PROMPT_VERSION } from '../retro/prompt';
import { stopCardSuggestions } from './cards';
import { mutate } from './data';

export type Generation =
  | { status: 'idle' }
  /**
   * templates는 나온 headline·insight의 틀이다. 회고 상세가 카드의 비교 줄을 정하는 데 쓴다. loaded는 모델을 다
   * 올렸는가, started는 모델이 첫 토큰을 냈는가다. 그 사이에는 기록(프롬프트)을 읽는 중이다
   */
  | {
      status: 'writing';
      sentences: string[];
      templates: string[];
      retrying: boolean;
      loaded: boolean;
      started: boolean;
    }
  /** 방금 만들어 저장했다. 화면의 DB 읽기가 따라오기 전에도 새 회고를 보인다 */
  | { status: 'saved'; facts: KeyedFacts; output: Output; modelId: string }
  | {
      status: 'fallback';
      reason: 'no-model' | 'load-failed' | 'check-failed' | 'save-failed' | 'stalled';
    }
  | { status: 'cancelled' };

/**
 * 사용할 모델. 설정이 없거나 레지스트리에서 빠진 모델이면 기본 모델이다(PRD 6장). 그 파일이 없으면 받아 둔 다른 모델을
 * 쓴다(PRD 4.7). 받은 모델이 하나도 없으면 고른 모델이고, 화면은 "모델 없음"으로 본다
 */
export const modelFor = (id: string | undefined) => {
  const chosen =
    APP_MODELS.find(m => m.id === id) ??
    APP_MODELS.find(m => m.id === DEFAULT_MODEL_ID) ??
    APP_MODELS[0];
  if (hasModel(chosen)) return chosen;
  // 고른 모델 파일이 없으면(다른 모델만 받았거나 쓰던 모델을 지웠다) 받아 둔 모델을 기본 모델부터 쓴다
  const byDefault = [...APP_MODELS].sort(
    (a, b) => Number(b.id === DEFAULT_MODEL_ID) - Number(a.id === DEFAULT_MODEL_ID),
  );
  return byDefault.find(hasModel) ?? chosen;
};

/**
 * 생성 감시. 모델이 이 시간 동안 토큰을 내지 않으면 멈춘 것으로 보고 끊는다. 첫 토큰은 모델 로드와 프롬프트 처리를
 * 기다려 길게 잡는다(폰에서 수십 초). 그 뒤로는 토큰이 끊이지 않고 온다
 */
export const STALL_MS = { first: 150_000, next: 30_000 };

/**
 * 회고 문장 생성(PRD 4.6, 6장 실행 정책). 생성할 때만 모델을 올리고, 화면을 나가거나 앱이 백그라운드로 가면 생성을
 * 취소하고 모델을 내린다. 필드가 완성될 때마다 문장이 하나씩 나오고, 사후 검사에 걸리면 지우고 다시 쓴다.
 * 성공하면 저장하고 saved로 바뀐다. 저장 직후 화면이 DB를 다시 읽는 사이에 "아직 회고가 없어요"가 비치지 않게 새 회고를
 * 상태에 들고 있는다. 폴백은 저장하지 않는다
 */
export function useGeneration(period: PeriodRef) {
  const [state, setState] = useState<Generation>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);
  const narrator = useRef<ReturnType<typeof llamaNarrator> | null>(null);

  const stop = () => {
    controller.current?.abort();
    controller.current = null;
    const loaded = narrator.current;
    narrator.current = null;
    void loaded?.release();
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active' && controller.current) {
        stop();
        setState({ status: 'cancelled' });
      }
    });
    return () => {
      subscription.remove();
      stop();
    };
  }, []);

  const start = async ({
    facts,
    names,
    modelId,
  }: {
    facts: Facts;
    names: Names;
    modelId?: string;
  }) => {
    stop();
    const model = modelFor(modelId);
    if (!hasModel(model)) {
      setState({ status: 'fallback', reason: 'no-model' });
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    // 카드 알림 추천이 모델을 쓰고 있으면 멈추고 내린다. 다음 로드는 내린 뒤에 한다(llama.ts releasing)
    void stopCardSuggestions();
    // 회고의 지시문은 늘 같아 처리 결과를 세션 파일로 다시 쓴다(PRD 6장)
    narrator.current = llamaNarrator(modelPath(model), {
      reuseSystem: true,
      onLoaded: () => {
        if (controller.current !== abort) return;
        setState(s => (s.status === 'writing' && !s.loaded ? { ...s, loaded: true } : s));
      },
    });
    setState({
      status: 'writing',
      sentences: [],
      templates: [],
      retrying: false,
      loaded: false,
      started: false,
    });

    // 토큰이 오래 오지 않으면 "쓰는 중"에 멈춰 있지 않고 폴백으로 간다. 네이티브 호출이 돌아오지 않아도 화면은 풀린다.
    // 세션 파일이 원인일 수 있어 지우고, 다시 시도는 세션 없이 한다
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (controller.current !== abort) return;
        stop();
        forgetSystemSessions();
        setState({ status: 'fallback', reason: 'stalled' });
      }, ms);
    };
    const base = narrator.current.generate;
    const generate: Generate = async (request, onToken, signal) => {
      arm(STALL_MS.first);
      let first = true;
      try {
        return await base(
          request,
          token => {
            arm(STALL_MS.next);
            if (first) {
              first = false;
              setState(s => (s.status === 'writing' && !s.started ? { ...s, started: true } : s));
            }
            onToken(token);
          },
          signal,
        );
      } finally {
        clearTimeout(timer);
      }
    };

    let result: NarrateResult;
    try {
      result = await narrate({
        facts,
        names,
        generate,
        signal: abort.signal,
        onSentence: sentence =>
          setState(s =>
            s.status === 'writing'
              ? {
                  ...s,
                  sentences: [...s.sentences, sentence.rendered],
                  templates:
                    sentence.field === 'suggestion' ? s.templates : [...s.templates, sentence.text],
                }
              : s,
          ),
        onRetry: () =>
          setState({
            status: 'writing',
            sentences: [],
            templates: [],
            retrying: true,
            loaded: true,
            started: true,
          }),
      });
    } catch {
      result = { status: 'fallback', reason: 'load-failed' };
    } finally {
      clearTimeout(timer);
    }
    if (controller.current !== abort) return;
    stop();

    if (result.status === 'done') {
      const keyed = result.keyed;
      const output = result.output;
      try {
        await mutate(db =>
          saveRetrospective(db, {
            kind: period.kind,
            periodStart: period.start,
            periodEnd: period.end,
            facts: keyed,
            output,
            modelId: model.id,
            promptVersion: PROMPT_VERSION,
          }),
        );
      } catch {
        // 호출부가 기다리지 않아(void) 던지면 화면이 '쓰는 중'에 멈춘다
        setState({ status: 'fallback', reason: 'save-failed' });
        return;
      }
      setState({ status: 'saved', facts: keyed, output, modelId: model.id });
    } else if (result.status === 'fallback') {
      setState({ status: 'fallback', reason: result.reason });
    } else if (result.status === 'cancelled') {
      setState({ status: 'cancelled' });
    } else {
      setState({ status: 'idle' });
    }
  };

  const cancel = () => {
    stop();
    setState({ status: 'cancelled' });
  };

  return { state, start, cancel };
}
