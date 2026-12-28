import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Link2, Pencil, Plus, UserCheck, XCircle } from 'lucide-react';
import {
  CaixinhaDirectoryItem,
  JoinRequest,
  PixKeyType,
  UserProfile,
} from '../types';
import { formatCaixinhaLabel, PIX_TYPE_LABELS } from '../lib/finance';
import {
  formatPersonName,
  formatPhoneBR,
  formatPixKey,
  getPixPlaceholder,
  normalizePersonName,
  validatePhoneField,
  validatePixKey,
} from '../lib/formatters';
import { Modal } from './Modal';

export function PreRegisterView({
  profile,
  directory,
  myRequests,
  invitedCaixinhaId,
  onClearInvite,
  onSubmit,
  onUpdateOwn,
}: {
  profile: UserProfile;
  directory: CaixinhaDirectoryItem[];
  myRequests: JoinRequest[];
  invitedCaixinhaId?: string;
  onClearInvite?: () => void;
  onSubmit: (input: {
    name: string;
    phone: string;
    caixinhaId: string;
    caixinhaName: string;
    caixinhaYear: number;
    requestedQuotas: number;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
    notes: string;
  }) => Promise<void>;
  onUpdateOwn: (
    requestId: string,
    updates: {
      name: string;
      phone: string;
      requestedQuotas: number;
      pix1Type: PixKeyType;
      pix1Key: string;
      pix1Bank: string;
      pix2Type: PixKeyType;
      pix2Key: string;
      pix2Bank: string;
      notes: string;
    }
  ) => Promise<void>;
}) {
  const [selectedCaixinhaId, setSelectedCaixinhaId] = useState<string>('');
  const [name, setName] = useState(formatPersonName(profile.displayName || ''));
  const [phone, setPhone] = useState(formatPhoneBR(profile.phone || ''));
  const [requestedQuotas, setRequestedQuotas] = useState(1);
  const [pix1Type, setPix1Type] = useState<PixKeyType>(profile.pix1Type || 'cpf');
  const [pix1Key, setPix1Key] = useState(
    formatPixKey(profile.pix1Key || '', profile.pix1Type || 'cpf')
  );
  const [pix1Bank, setPix1Bank] = useState(profile.pix1Bank || '');
  const [pix2Type, setPix2Type] = useState<PixKeyType>(profile.pix2Type || '');
  const [pix2Key, setPix2Key] = useState(
    profile.pix2Type ? formatPixKey(profile.pix2Key || '', profile.pix2Type) : profile.pix2Key || ''
  );
  const [pix2Bank, setPix2Bank] = useState(profile.pix2Bank || '');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [showNewForm, setShowNewForm] = useState(myRequests.length === 0);

  // Modal editar pré-cadastro pendente (sem alterar caixinha)
  const [editing, setEditing] = useState<JoinRequest | null>(null);
  const [edName, setEdName] = useState('');
  const [edPhone, setEdPhone] = useState('');
  const [edQuotas, setEdQuotas] = useState(1);
  const [edPix1Type, setEdPix1Type] = useState<PixKeyType>('cpf');
  const [edPix1Key, setEdPix1Key] = useState('');
  const [edPix1Bank, setEdPix1Bank] = useState('');
  const [edPix2Type, setEdPix2Type] = useState<PixKeyType>('');
  const [edPix2Key, setEdPix2Key] = useState('');
  const [edPix2Bank, setEdPix2Bank] = useState('');
  const [edNotes, setEdNotes] = useState('');
  const [edSaving, setEdSaving] = useState(false);
  const [edError, setEdError] = useState('');

  const invitedItem = invitedCaixinhaId
    ? directory.find((c) => c.id === invitedCaixinhaId) || null
    : null;

  useEffect(() => {
    if (invitedItem) {
      setSelectedCaixinhaId(invitedItem.id);
      setShowNewForm(true);
    } else if (!selectedCaixinhaId && directory.length > 0) {
      setSelectedCaixinhaId(directory[0].id);
    }
  }, [directory, selectedCaixinhaId, invitedItem]);

  useEffect(() => {
    if (myRequests.length === 0) {
      setShowNewForm(true);
    }
  }, [myRequests.length]);

  const pendingRequests = myRequests.filter((r) => r.status === 'pending');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError('');

    const cleanName = normalizePersonName(name);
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
      const target = directory.find((c) => c.id === selectedCaixinhaId);
      await onSubmit({
        name: cleanName,
        phone: phone.trim(),
        caixinhaId: target ? target.id : 'unassigned',
        caixinhaName: target ? target.name : 'Sem caixinha selecionada',
        caixinhaYear: target ? target.year : 0,
        requestedQuotas: Math.max(1, Math.min(50, requestedQuotas)),
        pix1Type,
        pix1Key: pix1Key.trim(),
        pix1Bank: pix1Bank.trim(),
        pix2Type,
        pix2Key: pix2Key.trim(),
        pix2Bank: pix2Bank.trim(),
        notes: notes.trim(),
      });
      setNotes('');
      setShowNewForm(false);
      if (invitedItem) {
        onClearInvite?.();
      }
    } finally {
      setSaving(false);
    }
  }

  function openEdit(r: JoinRequest) {
    const p1Type = r.pix1Type || 'cpf';
    const p2Type = r.pix2Type || '';
    setEditing(r);
    setEdName(formatPersonName(r.name));
    setEdPhone(formatPhoneBR(r.phone || ''));
    setEdQuotas(r.requestedQuotas);
    setEdPix1Type(p1Type);
    setEdPix1Key(formatPixKey(r.pix1Key || '', p1Type));
    setEdPix1Bank(r.pix1Bank || '');
    setEdPix2Type(p2Type);
    setEdPix2Key(p2Type ? formatPixKey(r.pix2Key || '', p2Type) : r.pix2Key || '');
    setEdPix2Bank(r.pix2Bank || '');
    setEdNotes(r.notes || '');
    setEdError('');
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEdError('');

    const cleanName = normalizePersonName(edName);
    if (cleanName.length < 2) {
      setEdError('Informe seu nome completo.');
      return;
    }
    const phoneErr = validatePhoneField(edPhone);
    if (phoneErr) {
      setEdError(phoneErr);
      return;
    }
    const pix1Err = validatePixKey(edPix1Key, edPix1Type, 'PIX 1');
    if (pix1Err) {
      setEdError(pix1Err);
      return;
    }
    if (edPix2Key.trim() && !edPix2Type) {
      setEdError('PIX 2: selecione o tipo da chave secundária.');
      return;
    }
    const pix2Err = validatePixKey(edPix2Key, edPix2Type, 'PIX 2');
    if (pix2Err) {
      setEdError(pix2Err);
      return;
    }

    setEdSaving(true);
    try {
      await onUpdateOwn(editing.id, {
        name: cleanName,
        phone: edPhone.trim(),
        requestedQuotas: Math.max(1, Math.min(50, edQuotas)),
        pix1Type: edPix1Type,
        pix1Key: edPix1Key.trim(),
        pix1Bank: edPix1Bank.trim(),
        pix2Type: edPix2Type,
        pix2Key: edPix2Key.trim(),
        pix2Bank: edPix2Bank.trim(),
        notes: edNotes.trim(),
      });
      setEditing(null);
    } finally {
      setEdSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Pré-cadastro em uma caixinha
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Envie seus dados e chaves PIX uma única vez e escolha a caixinha desejada. O
            administrador poderá revisar e aprovar sua entrada sem redigitar nada.
          </p>
        </div>
        {!showNewForm && (
          <button
            type="button"
            onClick={() => setShowNewForm(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo pré-cadastro
          </button>
        )}
      </div>

      {/* Pré-cadastros já enviados */}
      {myRequests.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
            Meus pré-cadastros
          </h3>
          {myRequests.map((r) => (
            <div
              key={r.id}
              className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {r.caixinhaId === 'unassigned'
                      ? 'Aguardando vinculação pelo Master'
                      : formatCaixinhaLabel(r.caixinhaName, r.caixinhaYear, r.caixinhaId)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {r.name} · {r.requestedQuotas} {r.requestedQuotas === 1 ? 'cota' : 'cotas'}
                    {r.phone ? ` · ${r.phone}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.status === 'pending' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <Clock className="w-3.5 h-3.5" />
                      Aguardando aprovação
                    </span>
                  )}
                  {r.status === 'approved' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aprovado
                    </span>
                  )}
                  {r.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                      <XCircle className="w-3.5 h-3.5" />
                      Recusado
                    </span>
                  )}
                  {r.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Editar
                    </button>
                  )}
                </div>
              </div>

              {(r.pix1Key || r.pix2Key) && (
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {r.pix1Key && (
                    <div>
                      PIX 1 ({PIX_TYPE_LABELS[r.pix1Type || ''] || 'Chave'}):{' '}
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {r.pix1Key}
                      </span>
                      {r.pix1Bank ? ` · ${r.pix1Bank}` : ''}
                    </div>
                  )}
                  {r.pix2Key && (
                    <div>
                      PIX 2 ({PIX_TYPE_LABELS[r.pix2Type || ''] || 'Chave'}):{' '}
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {r.pix2Key}
                      </span>
                      {r.pix2Bank ? ` · ${r.pix2Bank}` : ''}
                    </div>
                  )}
                </div>
              )}

              {r.status === 'pending' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Selecionou a caixinha errada? Somente o Master pode alterar a caixinha de um
                  pré-cadastro já enviado.
                </p>
              )}

              {r.status === 'rejected' && r.rejectionReason && (
                <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  Motivo: {r.rejectionReason}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Formulário de novo pré-cadastro */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          noValidate
          className="p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5"
        >
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {pendingRequests.length > 0 ? 'Solicitar entrada em outra caixinha' : 'Seus dados para pré-cadastro'}
            </h3>
          </div>

          {formError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {invitedItem ? 'Caixinha selecionada pelo link de convite' : 'Escolha a caixinha ativa'}
              </label>
              {invitedItem ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-teal-900 dark:text-teal-200 min-w-0">
                    <Link2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                    <span className="truncate">
                      {formatCaixinhaLabel(invitedItem.name, invitedItem.year, invitedItem.id)}
                    </span>
                  </div>
                  {onClearInvite && (
                    <button
                      type="button"
                      onClick={onClearInvite}
                      className="text-[11px] font-medium text-teal-800 dark:text-teal-300 underline hover:opacity-80 shrink-0 cursor-pointer text-left sm:text-right"
                    >
                      Trocar caixinha
                    </button>
                  )}
                </div>
              ) : directory.length > 0 ? (
                <select
                  value={selectedCaixinhaId}
                  onChange={(e) => setSelectedCaixinhaId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {directory.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCaixinhaLabel(c.name, c.year, c.id)}
                    </option>
                  ))}
                  <option value="unassigned">Não sei / deixar para o Master definir</option>
                </select>
              ) : (
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-500 dark:text-slate-400">
                  Nenhuma caixinha ativa disponível no momento. Seu pré-cadastro ficará visível
                  para o Master vincular assim que a caixinha for aberta.
                </div>
              )}
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {invitedItem
                  ? 'Link direto confirmado! Basta conferir seus dados e enviar o pré-cadastro.'
                  : 'Confira bem antes de enviar: depois de enviado, apenas o Master pode trocar a caixinha selecionada.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(formatPersonName(e.target.value))}
                placeholder="Nome e sobrenome"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                E-mail da conta
              </label>
              <input
                type="email"
                disabled
                value={profile.email}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500"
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

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Quantidade de cotas desejada *
              </label>
              <input
                type="number"
                required
                min={1}
                max={50}
                value={requestedQuotas}
                onChange={(e) => setRequestedQuotas(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Chave PIX 1 — Principal (prioritária)
            </h4>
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

            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
              Chave PIX 2 — Secundária (reserva)
            </h4>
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

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Observação (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: indicado por..., preferência de contato..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {myRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Enviando...' : 'Enviar pré-cadastro'}
            </button>
          </div>
        </form>
      )}

      {/* Modal de edição do próprio pré-cadastro pendente */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Editar meu pré-cadastro"
        subtitle={
          editing
            ? `Caixinha: ${editing.caixinhaName}${editing.caixinhaYear ? ` (${editing.caixinhaYear})` : ''} — somente o Master pode trocar a caixinha.`
            : undefined
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveEdit} noValidate className="space-y-4">
          {edError && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {edError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={edName}
                onChange={(e) => setEdName(formatPersonName(e.target.value))}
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
                value={edPhone}
                onChange={(e) => setEdPhone(formatPhoneBR(e.target.value))}
                placeholder="(91) 90000-0000"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cotas desejadas
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={edQuotas}
                onChange={(e) => setEdQuotas(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Observação
              </label>
              <input
                type="text"
                value={edNotes}
                onChange={(e) => setEdNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Chave PIX 1 (principal)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={edPix1Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setEdPix1Type(next);
                  setEdPix1Key((prev) => formatPixKey(prev, next));
                }}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="cpf">CPF / CNPJ</option>
                <option value="phone">Celular</option>
                <option value="email">E-mail</option>
                <option value="random">Chave aleatória</option>
              </select>
              <input
                type="text"
                placeholder={getPixPlaceholder(edPix1Type)}
                value={edPix1Key}
                onChange={(e) => setEdPix1Key(formatPixKey(e.target.value, edPix1Type))}
                className="px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="text"
                placeholder="Banco"
                value={edPix1Bank}
                onChange={(e) => setEdPix1Bank(e.target.value)}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 pt-1">
              Chave PIX 2 (secundária)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={edPix2Type}
                onChange={(e) => {
                  const next = e.target.value as PixKeyType;
                  setEdPix2Type(next);
                  setEdPix2Key((prev) => (next ? formatPixKey(prev, next) : ''));
                }}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Não informar</option>
                <option value="cpf">CPF / CNPJ</option>
                <option value="phone">Celular</option>
                <option value="email">E-mail</option>
                <option value="random">Chave aleatória</option>
              </select>
              <input
                type="text"
                disabled={!edPix2Type}
                placeholder={edPix2Type ? getPixPlaceholder(edPix2Type) : 'Selecione o tipo'}
                value={edPix2Key}
                onChange={(e) => setEdPix2Key(formatPixKey(e.target.value, edPix2Type))}
                className="px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
              <input
                type="text"
                disabled={!edPix2Type}
                placeholder="Banco"
                value={edPix2Bank}
                onChange={(e) => setEdPix2Bank(e.target.value)}
                className="px-2.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={edSaving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60 cursor-pointer"
            >
              {edSaving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
