import {
  BarChart3,
  FileCheck2,
  KeyRound,
  Landmark,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import { MASTER_EMAIL } from '../lib/firebase';

export function AboutView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Bem-vindo ao Caixinha Fácil
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
          Plataforma reutilizável para organizar caixinhas coletivas com regras próprias por edição
          anual, controle de comprovantes, empréstimos, rifas e fechamento transparente.
        </p>
      </div>

      {/* Como funcionam os perfis */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Como funcionam os níveis de acesso
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Master</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Cria novas caixinhas, define quem são os administradores de cada grupo e controla
              quais permissões cada administrador pode exercer.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Administrador
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Gerencia exclusivamente a caixinha em que foi adicionado: cadastra participantes,
              confere comprovantes, controla empréstimos, rifas e o PIX oficial de recebimento.
            </p>
          </div>
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Participante
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Consulta sua própria conta e metas, visualiza o PIX oficial da caixinha, envia
              comprovantes de pagamento e mantém suas chaves PIX atualizadas.
            </p>
          </div>
        </div>
      </section>

      {/* Recursos principais */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Orientações e recursos principais
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
          <div className="flex items-start gap-3">
            <Landmark className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Regras configuráveis por ciclo
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Cada edição anual permite ajustar nome, parcelas, juros, dia de corte, rifas, taxa
                de administração, desistência e datas de fechamento.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <FileCheck2 className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Comprovantes e conferência
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                O participante anexa o comprovante diretamente no lançamento pendente. Ao aprovar, o
                administrador dá baixa automática; ao recusar, informa o motivo.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <BarChart3 className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Empréstimos, agendamentos e rifas
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Controle de limite por cota, regra de dia de corte, multa por cancelamento de
                agendamento e rifas com prêmio fixo, percentual ou objeto.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Fechamento transparente
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Apuração automática da meta mínima de juros, descontos de rifas não pagas, repasse
                líquido dos sorteios e taxa de administração.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <KeyRound className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chaves PIX (principal e reserva)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Em <strong>Meu PIX e perfil</strong> você salva até duas chaves para receber
                valores. O PIX oficial da caixinha fica visível no painel para cópia rápida.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Acesso como aplicativo no celular
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Use o botão <strong>Instalar app</strong> no topo da tela. No Android, instala pelo
                Chrome ou Edge; no iPhone, pelo Safari em <em>Compartilhar → Adicionar à Tela de
                Início</em>.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Créditos e informações do sistema */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Caixinha Fácil</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Créditos e informações do sistema
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm">
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sistema</dt>
            <dd className="text-slate-900 dark:text-slate-100 font-medium mt-0.5">
              Caixinha Fácil
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Versão</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100 mt-0.5">1.0.0</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Criador / Responsável
            </dt>
            <dd className="text-slate-900 dark:text-slate-100 font-medium mt-0.5 break-all">
              {MASTER_EMAIL}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ano</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100 mt-0.5">2026</dd>
          </div>
        </dl>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          © 2026 Caixinha Fácil. Todos os direitos reservados.
        </div>
      </section>
    </div>
  );
}
