export default function Binary() {
  const downloadUrl = '/binary/setup.exe';
  const fileName = 'Gestao-Admin-Setup.exe';

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">Baixar aplicativo</h1>
        <p className="page-desc">
          Instalador do app de gestão (Electron) para Windows. Baixe e instale para usar o painel no computador.
        </p>
      </header>
      <div className="card" style={{ maxWidth: 420 }}>
        <a
          href={downloadUrl}
          download={fileName}
          className="btn btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
        >
          Baixar setup.exe
        </a>
        <p className="muted-text" style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
          Arquivo: <strong>{fileName}</strong>
        </p>
      </div>
    </div>
  );
}
