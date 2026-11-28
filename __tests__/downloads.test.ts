import Files from '../src/native/NativeSpendbackFiles';
import { APP_MODELS } from '../src/retro/models';
import { useDataStore } from '../src/state/data';
import { useDownloads } from '../src/state/downloads';

/**
 * 모델 내려받기 저장소(PRD 4.7). 받는 중에 다시 누르면 같은 .part에 두 작업이 이어 써 파일이 깨진다. 이어받기는 받아 둔
 * 만큼에서 진행률을 시작하고, 다 받으면 화면이 다시 읽는다(카드 알림의 "모델 없음")
 */
const model = APP_MODELS[0];
const files = jest.mocked(Files);

test('받는 중에 다시 받기를 누르면 무시하고, 이어받기는 받아 둔 만큼에서 시작한다', async () => {
  let finish: () => void = () => {};
  files.download.mockImplementation(() => new Promise<void>(resolve => (finish = resolve)));
  files.fileSize.mockImplementation(path => (path.endsWith('.part') ? 400 : -1));
  const version = useDataStore.getState().version;

  const first = useDownloads.getState().start(model);
  expect(useDownloads.getState().downloads[model.id]).toEqual({
    status: 'downloading',
    received: 400,
    total: model.sizeBytes,
  });
  await useDownloads.getState().start(model);
  expect(files.download).toHaveBeenCalledTimes(1);

  finish();
  await first;
  expect(useDownloads.getState().downloads[model.id]).toBeUndefined();
  expect(useDataStore.getState().version).toBe(version + 1);
});
