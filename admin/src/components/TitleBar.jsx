import { useState, useEffect } from 'react';

const TITLE = 'Gestão — Admin';

export default function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const api = typeof window !== 'undefined' && window.electronAPI;

  useEffect(() => {
    if (!api?.windowIsMaximized) return;
    const check = () => api.windowIsMaximized().then(setIsMaximized);
    check();
    const interval = setInterval(check, 500);
    return () => clearInterval(interval);
  }, [api]);

  if (!api?.windowClose) return null;

  const handleMinimize = () => api.windowMinimize();
  const handleMaximize = async () => {
    await api.windowMaximize();
    const maximized = await api.windowIsMaximized();
    setIsMaximized(maximized);
  };
  const handleClose = () => api.windowClose();

  return (
    <header className="electron-title-bar" data-electron-drag>
      <div className="electron-title-bar__title">{TITLE}</div>
      <div className="electron-title-bar__controls" data-electron-no-drag>
        <button
          type="button"
          className="electron-title-bar__btn electron-title-bar__btn--min"
          onClick={handleMinimize}
          aria-label="Minimizar"
          title="Minimizar"
        />
        <button
          type="button"
          className={`electron-title-bar__btn electron-title-bar__btn--max ${isMaximized ? 'restore' : ''}`}
          onClick={handleMaximize}
          aria-label={isMaximized ? 'Restaurar' : 'Maximizar'}
          title={isMaximized ? 'Restaurar' : 'Maximizar'}
        />
        <button
          type="button"
          className="electron-title-bar__btn electron-title-bar__btn--close"
          onClick={handleClose}
          aria-label="Fechar"
          title="Fechar"
        />
      </div>
    </header>
  );
}
