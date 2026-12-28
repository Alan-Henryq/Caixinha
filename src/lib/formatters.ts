import { PixKeyType } from '../types';

const LOWERCASE_WORDS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Formata nomes e sobrenomes com a primeira letra maiúscula e demais minúsculas,
 * mantendo preposições comuns (da, de, do, das, dos, e) em minúsculas quando não forem a primeira palavra.
 * Preserva um espaço final enquanto o usuário está digitando.
 */
export function formatPersonName(value: string): string {
  if (!value) return '';
  const hasTrailingSpace = /\s$/.test(value);
  const collapsed = value.replace(/^\s+/, '').replace(/\s{2,}/g, ' ');
  const parts = collapsed.split(' ');
  const formatted = parts
    .map((word, index) => {
      if (!word) return '';
      const lower = word.toLocaleLowerCase('pt-BR');
      if (index > 0 && LOWERCASE_WORDS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
    })
    .join(' ');
  if (hasTrailingSpace && formatted && !formatted.endsWith(' ')) {
    return `${formatted} `;
  }
  return formatted;
}

/** Normaliza nome ao salvar (remove espaços extras nas pontas e aplica maiúscula/minúscula). */
export function normalizePersonName(value: string): string {
  return formatPersonName(value.trim()).trim();
}

/** Extrai apenas dígitos. */
export function onlyDigits(value: string): string {
  return (value || '').replace(/\D/g, '');
}

/** Formata telefone brasileiro: (91) 98936-8707 (celular) ou (91) 3234-5678 (fixo). */
export function formatPhoneBR(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Valida telefone brasileiro opcional (vazio é válido; se preenchido, exige DDD + 8 ou 9 dígitos). */
export function isValidPhoneBR(value: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return true;
  return /^\([1-9][0-9]\)\s(?:9[0-9]{4}|[2-9][0-9]{3})-[0-9]{4}$/.test(formatPhoneBR(trimmed)) &&
    [10, 11].includes(onlyDigits(trimmed).length);
}

/** Formata CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00) conforme quantidade de dígitos. */
export function formatCpfCnpj(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  if (!digits) return '';
  if (digits.length <= 11) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let check1 = (sum * 10) % 11;
  if (check1 === 10) check1 = 0;
  if (check1 !== Number(cpf[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  let check2 = (sum * 10) % 11;
  if (check2 === 10) check2 = 0;
  return check2 === Number(cpf[10]);
}

export function isValidCnpj(value: string): boolean {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (base: string, weights: number[]) => {
    const sum = weights.reduce((acc, w, i) => acc + Number(base[i]) * w, 0);
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };
  const d1 = calc(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(cnpj[12])) return false;
  const d2 = calc(cnpj.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(cnpj[13]);
}

export function isValidCpfCnpj(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length === 11) return isValidCpf(digits);
  if (digits.length === 14) return isValidCnpj(digits);
  return false;
}

/** Normaliza e-mail (sem espaços e tudo em minúsculas). */
export function normalizeEmailInput(value: string): string {
  return (value || '').replace(/\s/g, '').toLowerCase();
}

export function isValidEmail(value: string): boolean {
  const email = (value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Formata chave aleatória PIX (EVP) no padrão oficial UUID:
 * xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx (32 caracteres hexadecimais).
 */
export function formatRandomPixKey(value: string): string {
  const hex = (value || '').replace(/[^a-fA-F0-9]/g, '').toLowerCase().slice(0, 32);
  if (!hex) return '';
  if (hex.length <= 8) return hex;
  if (hex.length <= 12) return `${hex.slice(0, 8)}-${hex.slice(8)}`;
  if (hex.length <= 16) return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12)}`;
  if (hex.length <= 20) {
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16)}`;
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isValidRandomPixKey(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    (value || '').trim()
  );
}

/** Aplica a máscara adequada conforme o tipo da chave PIX selecionado. */
export function formatPixKey(value: string, type: PixKeyType): string {
  if (!value) return '';
  switch (type) {
    case 'cpf':
      return formatCpfCnpj(value);
    case 'phone':
      return formatPhoneBR(value);
    case 'email':
      return normalizeEmailInput(value);
    case 'random':
      return formatRandomPixKey(value);
    default:
      return value;
  }
}

/** Placeholder contextual para cada tipo de chave PIX. */
export function getPixPlaceholder(type: PixKeyType): string {
  switch (type) {
    case 'cpf':
      return '000.000.000-00 ou CNPJ';
    case 'phone':
      return '(91) 90000-0000';
    case 'email':
      return 'nome@exemplo.com';
    case 'random':
      return 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
    default:
      return 'Chave PIX';
  }
}

/** Valida chave PIX (opcional: vazio retorna null). Retorna mensagem de erro em português se inválida. */
export function validatePixKey(value: string, type: PixKeyType, label = 'Chave PIX'): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return null;
  if (type === 'cpf' && !isValidCpfCnpj(trimmed)) {
    return `${label}: informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.`;
  }
  if (type === 'phone' && !isValidPhoneBR(trimmed)) {
    return `${label}: informe um telefone válido no formato (91) 90000-0000.`;
  }
  if (type === 'email' && !isValidEmail(trimmed)) {
    return `${label}: informe um e-mail válido (ex.: nome@exemplo.com).`;
  }
  if (type === 'random' && !isValidRandomPixKey(trimmed)) {
    return `${label}: chave aleatória deve seguir o padrão xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.`;
  }
  return null;
}

/** Valida telefone e retorna mensagem de erro em português ou null. */
export function validatePhoneField(value: string): string | null {
  if (!isValidPhoneBR(value)) {
    return 'Telefone inválido. Use o formato (91) 90000-0000.';
  }
  return null;
}

/** Valida e-mail e retorna mensagem de erro em português ou null. */
export function validateEmailField(value: string, required = false): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return required ? 'Informe um e-mail válido.' : null;
  if (!isValidEmail(trimmed)) {
    return 'E-mail inválido. Confira se digitou @ e domínio (ex.: nome@exemplo.com).';
  }
  return null;
}
