import { useState } from 'react';
import { sendEmailVerification, signOut, User } from 'firebase/auth';
import { Loader2, LogOut, MailCheck, RefreshCw, Send, Wallet } from 'lucide-react';
import { auth } from '../lib/firebase';

export function EmailVerificationView({
  user,
  onVerified,
}: {
  user: User;
  onVerified: (refreshedUser: User) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleCheckVerified() {
    setChecking(true);
    setError('');
    setMessage('');
    try {
      await user.reload();
      const fresh = auth.currentUser;
      if (fresh?.emailVerified) {
        await fresh.getIdToken(true);
        onVerified(fresh);
      } else {
        setError('Ainda não identificamos a confirmação. Abra o link enviado para o seu e-mail e tente novamente.');
      }
    } catch {
      setError('Não foi possível verificar agora. Tente novamente em instantes.');
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError('');
    setMessage('');
    try {
      await sendEmailVerification(user);
      setMessage('Novo e-mail de confirmação enviado. Confira sua caixa de entrada e spam.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setError('Aguarde alguns instantes antes de solicitar outro e-mail.');
      } else {
        setError('Não foi possível reenviar agora. Tente novamente mais tarde.');
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between px-5 sm:px-8 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Caixinha Fácil
          </span>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sair
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-[420px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto mb-4">
            <MailCheck className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Confirme seu e-mail
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Enviamos um link de confirmação para{' '}
            <strong className="text-slate-900 dark:text-slate-100 break-all">
              {user.email}
            </strong>
            . Abra o link na sua caixa de entrada (ou spam) para liberar o acesso seguro ao sistema.
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 text-left">
              {error}
            </div>
          )}

          {message && (
            <div className="mt-4 p-3 rounded-lg border border-teal-200 dark:border-teal-900/70 bg-teal-50 dark:bg-teal-950/40 text-xs text-teal-800 dark:text-teal-300 text-left">
              {message}
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={checking || resending}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {checking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Já confirmei meu e-mail</span>
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={checking || resending}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {resending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Reenviar e-mail de confirmação</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
