import { TestScene } from './TestScene';

/** Empty application of milestone 0: the frame of the project, no model yet. */
export function App() {
  return (
    <main className="app">
      <h1>ЗиУ-682Б: виртуальный технический музей</h1>
      <p>Каркас проекта. Модель кузова, салона и кабины появится в вехе К.</p>
      <TestScene />
      <p className="app-version">Версия сборки: {__BUILD_VERSION__}</p>
    </main>
  );
}
