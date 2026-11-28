import { create } from 'zustand';

import { type DownloadFailure, Files, failureOf, modelPath, partialBytes } from '../native/files';
import { type Model, modelUrl } from '../retro/models';
import { useDataStore } from './data';

/**
 * 모델 내려받기 상태(PRD 4.7). 받는 일은 네이티브 스레드가 하므로 화면을 나가도 이어진다. 진행률은 네이티브 이벤트로
 * 오고, 이 저장소가 모델마다 들고 있다
 */
type Download =
  | { status: 'downloading'; received: number; total: number }
  | { status: 'failed'; failure: DownloadFailure };

type DownloadState = {
  downloads: Record<string, Download | undefined>;
  start: (model: Model) => Promise<void>;
  cancel: (model: Model) => void;
};

let subscribed = false;

export const useDownloads = create<DownloadState>((set, get) => ({
  downloads: {},
  start: async model => {
    // 받는 중에 다시 누르면 같은 .part에 두 작업이 이어 써 파일이 깨진다
    if (get().downloads[model.id]?.status === 'downloading') return;
    if (!subscribed) {
      subscribed = true;
      Files.onDownloadProgress(({ id, received, total }) => {
        const current = get().downloads[id];
        if (current?.status !== 'downloading') return;
        set(state => ({
          downloads: { ...state.downloads, [id]: { status: 'downloading', received, total } },
        }));
      });
    }
    set(state => ({
      downloads: {
        ...state.downloads,
        // 이어받으면 받아 둔 만큼에서 시작한다. 네이티브가 앞부분을 다시 해시하는 동안 0%로 보이지 않는다
        [model.id]: {
          status: 'downloading',
          received: partialBytes(model),
          total: model.sizeBytes,
        },
      },
    }));
    try {
      await Files.download(
        model.id,
        modelUrl(model),
        modelPath(model),
        model.sha256,
        model.sizeBytes,
      );
      set(state => ({ downloads: { ...state.downloads, [model.id]: undefined } }));
      // 모델이 생겼다. "모델 없음"을 보이던 화면(카드 알림 등)이 다시 읽는다
      useDataStore.getState().bump();
    } catch (error) {
      set(state => ({
        downloads: {
          ...state.downloads,
          [model.id]: { status: 'failed', failure: failureOf(error) },
        },
      }));
    }
  },
  cancel: model => Files.cancelDownload(model.id),
}));
