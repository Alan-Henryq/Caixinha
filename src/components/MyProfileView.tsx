import { useEffect, useState } from 'react';
import { Member, PixKeyType, UserProfile } from '../types';
import {
  formatPersonName,
  formatPhoneBR,
  formatPixKey,
  getPixPlaceholder,
  normalizePersonName,
  validatePhoneField,
  validatePixKey,
} from '../lib/formatters';

export function MyProfileView({
  profile,
  currentMember,
  onSave,
}: {
  profile: UserProfile;
  currentMember: Member | null;
  onSave: (data: {
    displayName: string;
    phone: string;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
  }) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(currentMember?.phone || profile.phone || '');
  const [pix1Type, setPix1Type] = useState<PixKeyType>(
    currentMember?.pix1Type || profile.pix1Type || 'cpf'
  );
  const [pix1Key, setPix1Key] = useState(currentMember?.pix1Key || profile.pix1Key || '');
  const [pix1Bank, setPix1Bank] = useState(currentMember?.pix1Bank || profile.pix1Bank || '');
  const [pix2Type, setPix2Type] = useState<PixKeyType>(
    currentMember?.pix2Type || profile.pix2Type || ''
  );
  const [pix2Key, setPix2Key] = useState(currentMember?.pix2Key || profile.pix2Key || '');
  const [pix2Bank, setPix2Bank] = useState(currentMember?.pix2Bank || profile.pix2Bank || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const p1Type = currentMember?.pix1Type || profile.pix1Type || 'cpf';
    const p2Type = currentMember?.pix2Type || profile.pix2Type || '';
    setDisplayName(formatPersonName(profile.displayName || ''));
    setPhone(formatPhoneBR(currentMember?.phone || profile.phone || ''));
    setPix1Type(p1Type);
    setPix1Key(formatPixKey(currentMember?.pix1Key || profile.pix1Key || '', p1Type));
    setPix1Bank(currentMember?.pix1Bank || profile.pix1Bank || '');
    setPix2Type(p2Type);
    setPix2Key(
      p2Type
        ? formatPixKey(currentMember?.pix2Key || profile.pix2Key || '', p2Type)
        : currentMember?.pix2Key || profile.pix2Key || ''
    );
    setPix2Bank(currentMember?.pix2Bank || profile.pix2Bank || '');
    setFormError('');
  }, [profile, currentMember]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    const cleanName = normalizePersonName(displayName);
    if (cleanName.length < 2) {
      setFormError('Informe seu nome completo.');
      return;
    }
    const phoneErr = validatePhoneField(phone);
    if (phoneErr) {
      setFormError(phoneErr);
      return;
    }
    const pix1Err = validatePixKey(pix1Key, pix1Type, 'PIX 1');
    if (pix1Err) {
      setFormError(pix1Err);
      return;
    }
    if (pix2Key.trim() && !pix2Type) {
      setFormError('PIX 2: selecione o tipo da chave secundária.');
      return;
    }
    const pix2Err = validatePixKey(pix2Key, pix2Type, 'PIX 2');
    if (pix2Err) {
      setFormError(pix2Err);
      return;
    }

    setSaving(true);
    try {
      await onSave({
        displayName: cleanName,
        phone: phone.trim(),
        pix1Type,
        pix1Key: pix1Key.trim(),
        pix1Bank: pix1Bank.trim(),
        pix2Type,
        pix2Key: pix2Key.trim(),
        pix2Bank: pix2Bank.trim(),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Meus dados e chaves PIX
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mantenha suas chaves PIX atualizadas para receber empréstimos, prêmios de sorteio e o fechamento da caixinha.
        </p>
      </div>

      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        {formError && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            {formError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nome
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(formatPersonName(e.target.value))}
              placeholder="Nome e sobrenome"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Telefone / WhatsApp
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
              placeholder="(91) 90000-0000"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          E-mail de acesso: <strong className="text-slate-700 dark:text-slate-300">{profile.email}</strong>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Chave PIX 1 — Principal (prioritária)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={pix1Type}
              onChange={(e) => {
                const next = e.target.value as PixKeyType;
                setPix1Type(next);
                setPix1Key((prev) => formatPixKey(prev, next));
              }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="cpf">CPF / CNPJ</option>
              <option value="phone">Celular</option>
              <option value="email">E-mail</option>
              <option value="random">Chave aleatória</option>
            </select>
            <input
              type="text"
              placeholder={getPixPlaceholder(pix1Type)}
              value={pix1Key}
              onChange={(e) => setPix1Key(formatPixKey(e.target.value, pix1Type))}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Banco (opcional)"
              value={pix1Bank}
              onChange={(e) => setPix1Bank(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-2">
            Chave PIX 2 — Secundária (alternativa)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={pix2Type}
              onChange={(e) => {
                const next = e.target.value as PixKeyType;
                setPix2Type(next);
                setPix2Key((prev) => (next ? formatPixKey(prev, next) : ''));
              }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Não informar</option>
              <option value="cpf">CPF / CNPJ</option>
              <option value="phone">Celular</option>
              <option value="email">E-mail</option>
              <option value="random">Chave aleatória</option>
            </select>
            <input
              type="text"
              disabled={!pix2Type}
              placeholder={pix2Type ? getPixPlaceholder(pix2Type) : 'Selecione o tipo'}
              value={pix2Key}
              onChange={(e) => setPix2Key(formatPixKey(e.target.value, pix2Type))}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
            />
            <input
              type="text"
              disabled={!pix2Type}
              placeholder="Banco (opcional)"
              value={pix2Bank}
              onChange={(e) => setPix2Bank(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Salvando...' : 'Salvar meus dados'}
        </button>
      </div>
    </form>
  );
}
