/**
 * Configuração do build de PRODUÇÃO (`npm run me -- products build b01-confeitaria --env producao`).
 * Entra no lugar de config.ts só nesse build. Só a chave PÚBLICA fica aqui; a privada nunca vai para o
 * repositório (fica no computador do titular e no cofre de segredos da hospedagem).
 *
 * Preencher depois das decisões do titular (HUMAN_ACTIONS_REQUIRED.md):
 * - LICENSE_PUBLIC_KEY: a "Chave pública" que `npm run me -- products license keygen b01-confeitaria --env producao` mostrar.
 * - SUPPORT_EMAIL: o e-mail de suporte decidido.
 * O build recusa este arquivo enquanto houver PENDENTE, e-mail vazio ou a chave de teste.
 */
export const ENVIRONMENT: 'teste' | 'producao' = 'producao';
export const LICENSE_PUBLIC_KEY = 'PENDENTE';
export const SUPPORT_EMAIL = 'PENDENTE';
export const REVOKED_URL = './revoked.json';
export const APP_VERSION = '1.0.0';
