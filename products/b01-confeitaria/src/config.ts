/**
 * Configuração do build. Só a chave PÚBLICA de licença entra no app; a privada nunca vai para o
 * repositório. Esta é a chave do AMBIENTE DE TESTE (par gerado com `me products license keygen`,
 * privada em data/keys/, fora do git). A chave de produção será gerada quando houver servidor de
 * licenças (Etapa 08), com aprovação do Luis.
 */
export const ENVIRONMENT: 'teste' | 'producao' = 'teste';
export const LICENSE_PUBLIC_KEY = 'y-r3BHf5lybJmBEQrTRDHoNQpQLOE8hXtHj5eQCIv-8';
export const SUPPORT_EMAIL = '';
export const REVOKED_URL = './revoked.json';
export const APP_VERSION = '1.0.0';
