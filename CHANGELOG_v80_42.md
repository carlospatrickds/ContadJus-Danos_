# ContadJus v80.42: instalar como aplicativo

- O site pode ser instalado pelo navegador, com ícone e janela próprios. O botão "Instalar" aparece no topo quando o navegador oferece a instalação.
- Arquivos novos: `manifest.json`, `js/instalar.js` e, em `assets`, `app-192.png`, `app-512.png`, `app-mascara-512.png` e `app-apple-180.png`. No `index.html` entraram as chamadas desses arquivos e o botão. O `css/style.css` ajusta o topo para caber o botão.
- O aplicativo abre o próprio site: precisa de internet e recebe as novas versões sem reinstalar. Não há service worker, para nenhum índice antigo ficar guardado no aparelho.
- Motor, índices, `app.js` e login não mudaram.
