import { useEffect, useState } from 'react';
import { Member, PixKeyType, UserProfile } from '../types';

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

  useEffect(() => {
    setDisplayName(profile.displayName);
    setPhone(currentMember?.phone || profile.phone || '');
    setPix1Type(currentMember?.pix1Type || profile.pix1Type || 'cpf');
    setPix1Key(currentMember?.pix1Key || profile.pix1Key || '');
    setPix1Bank(currentMember?.pix1Bank || profile.pix1Bank || '');
    setPix2Type(currentMember?.pix2Type || profile.pix2Type || '');
    setPix2Key(currentMember?.pix2Key || profile.pix2Key || '');
    setPix2Bank(currentMember?.pix2Bank || profile.pix2Bank || '');
  }, [profile, currentMember]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        displayName,
        phone,
        pix1Type,
        pix1Key,
        pix1Bank,
        pix2Type,
        pix2Key,
        pix2Bank,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Meus dados e chaves PIX
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mantenha suas chaves PIX atualizadas para receber empréstimos, prêmios de sorteio e o fechamento da caixinha.
        </p>
      </div>

      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nome
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Telefone / WhatsApp
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(00) 90000-0000"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          E-mail de acesso Google: <strong className="text-slate-700 dark:text-slate-300">{profile.email}</strong>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Chave PIX 1 — Principal (prioritária)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={pix1Type}
              onChange={(e) => setPix1Type(e.target.value as PixKeyType)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="cpf">CPF / CNPJ</option>
              <option value="phone">Celular</option>
              <option value="email">E-mail</option>
              <option value="random">Chave aleatória</option>
            </select>
            <input
              type="text"
              placeholder="Sua chave PIX principal"
              value={pix1Key}
              onChange={(e) => setPix1Key(e.target.value)}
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
              onChange={(e) => setPix2Type(e.target.value as PixKeyType)}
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
              placeholder="Chave PIX alternativa"
              value={pix2Key}
              onChange={(e) => setPix2Key(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              placeholder="Banco (opcional)"
              value={pix2Bank}
              onChange={(e) => setPix2Bank(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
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
