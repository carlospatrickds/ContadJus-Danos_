# ContadJus v80.40: tela de login

- Tela de login igual à do contadjus.com.br, com o mesmo cadastro de usuários (Supabase), "Esqueci minha senha", criação de nova senha e botão "Sair" no topo.
- Arquivos novos: `css/auth.css`, `js/auth.js`, `js/supabase.js`, `assets/contadjus-login.png`. No `index.html` entraram a tela, o botão e as chamadas desses arquivos.
- Motor, índices e `app.js` não mudaram.

## O que o login protege

O site é estático: o login fecha a tela para quem usa o sistema normalmente, mas os arquivos continuam públicos e quem tem conhecimento técnico consegue contornar. Os dados dos casos não são enviados a servidor; ficam no navegador e nos arquivos `.dmmcalc`.

## Configuração no Supabase

Em Authentication > URL Configuration > Redirect URLs, incluir o endereço em que este site está publicado, com a barra no fim. Sem isso, o link de "Esqueci minha senha" abre o endereço padrão do projeto (Site URL).
