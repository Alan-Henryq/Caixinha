import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Banknote,
  Calculator,
  FileCheck2,
  Home,
  Info,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Ticket,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppSection,
  Caixinha,
  CaixinhaDirectoryItem,
  CaixinhaNotice,
  JoinRequest,
  LedgerEntry,
  Loan,
  LoanSchedule,
  Member,
  MemberRole,
  Membership,
  PixKeyType,
  Raffle,
  Receipt,
  UserProfile,
} from './types';
import { auth, MASTER_EMAIL, parseFirestoreErrorMessage, testConnection } from './lib/firebase';
import {
  calculateLoanInterestSchedule,
  computeMinInterestOffsetMap,
  formatCaixinhaLabel,
  getCaixinhaCode,
  isScheduleExpired,
  todayISO,
} from './lib/finance';
import {
  addCustomLedgerEntry,
  addMemberToCaixinha,
  addRaffleWinner,
  approveJoinRequest,
  cancelExpiredScheduleWithoutPenalty,
  cancelLoanSchedule,
  convertScheduleToLoan,
  createCaixinha,
  createJoinRequest,
  createLoan,
  createLoanSchedule,
  createRaffle,
  deleteCaixinhaDeep,
  deleteJoinRequest,
  deleteMemberDoc,
  deleteUserProfile,
  ensureUserProfile,
  executeSystemReset,
  fetchAccessibleCaixinhas,
  fetchActiveCaixinhaDirectory,
  fetchAllJoinRequestsForMaster,
  fetchAllUsersForMaster,
  fetchJoinRequestsForCaixinha,
  fetchMyJoinRequests,
  fetchReceipts,
  generateScheduleForMember,
  importMembersFromCaixinha,
  loadCaixinhaBundle,
  markLedgerEntryPaid,
  reassignJoinRequestCaixinha,
  rejectJoinRequest,
  requestScheduleWithdrawal,
  rescheduleLoanSchedule,
  revertWaivedLedgerEntry,
  reviewReceipt,
  setUserProfileDisabled,
  submitLoanAmortization,
  submitPaymentReceipt,
  syncActiveLoansInterestEntries,
  updateCaixinha,
  updateJoinRequestDetails,
  updateMemberInCaixinha,
  updateOwnMemberPix,
  updateUserProfile,
  waiveLedgerEntry,
} from './lib/db';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer, ToastMessage } from './components/Toast';
import { LoginView } from './components/LoginView';
import { CreateCaixinhaModal } from './components/CreateCaixinhaModal';
import { HomeView } from './components/HomeView';
import { DashboardView } from './components/DashboardView';
import { MembersView } from './components/MembersView';
import {
  LedgerView,
  ReceiptsView,
  UploadReceiptModal,
} from './components/LedgerAndReceiptsView';
import { LoansView } from './components/LoansView';
import { RafflesView } from './components/RafflesView';
import { ClosingView } from './components/ClosingView';
import { MasterAdminsView, SettingsView } from './components/SettingsAndMasterView';
import { ResetRequest, SystemResetPanel } from './components/SystemResetPanel';
import { MyProfileView } from './components/MyProfileView';
import { PreRegisterView } from './components/PreRegisterView';
import { AboutView } from './components/AboutView';
import { EmailVerificationView } from './components/EmailVerificationView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SimulatorModal } from './components/SimulatorModal';
import { InviteLinkModal } from './components/InviteLinkModal';
import { consumeSharedReceipt, readSharedReceiptFlagFromUrl } from './lib/sharedReceipt';

function MainApp() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('cf_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [caixinhas, setCaixinhas] = useState<Caixinha[]>([]);
  const [activeCaixinhaId, setActiveCaixinhaId] = useState<string>('');
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [schedules, setSchedules] = useState<LoanSchedule[]>([]);
  const [raffles, setRaffles] = useState<Raffle[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allMemberships, setAllMemberships] = useState<Membership[]>([]);
  const [caixinhaDirectory, setCaixinhaDirectory] = useState<CaixinhaDirectoryItem[]>([]);
  const [myJoinRequests, setMyJoinRequests] = useState<JoinRequest[]>([]);
  const [activeJoinRequests, setActiveJoinRequests] = useState<JoinRequest[]>([]);
  const [allJoinRequests, setAllJoinRequests] = useState<JoinRequest[]>([]);

  const [section, setSection] = useState<AppSection>('home');
  const [loansTab, setLoansTab] = useState<'loans' | 'schedules'>('loans');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [uploadEntry, setUploadEntry] = useState<LedgerEntry | null>(null);
  const [pendingSharedFile, setPendingSharedFile] = useState<File | null>(null);
  const [sharedModalOpen, setSharedModalOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [invitedCaixinhaId, setInvitedCaixinhaId] = useState<string>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('convite')?.trim() || '';
      if (fromUrl) {
        localStorage.setItem('cf_invite_caixinha', fromUrl);
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState({}, '', cleanUrl);
        return fromUrl;
      }
      return localStorage.getItem('cf_invite_caixinha') || '';
    } catch {
      return '';
    }
  });
  const [inviteAutoRouted, setInviteAutoRouted] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const handleClearInvite = useCallback(() => {
    setInvitedCaixinhaId('');
    setInviteAutoRouted(true);
    try {
      localStorage.removeItem('cf_invite_caixinha');
    } catch {
      // ignore
    }
  }, []);

  const notify = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('cf_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Startup Firestore connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Check if app was opened via Android Web Share Target with a receipt file
  useEffect(() => {
    let active = true;
    const flag = readSharedReceiptFlagFromUrl();
    if (flag === 'vazio') {
      notify(
        'Nenhum arquivo encontrado no compartilhamento. Compartilhe a imagem ou PDF do comprovante.',
        'error'
      );
      return;
    }
    if (flag === 'erro') {
      notify('Não foi possível ler o arquivo compartilhado. Anexe diretamente pelo app.', 'error');
      return;
    }
    consumeSharedReceipt().then((file) => {
      if (!active || !file) return;
      setPendingSharedFile(file);
      notify('Comprovante recebido! Abra a caixinha para escolher o lançamento.');
    });
    return () => {
      active = false;
    };
  }, [notify]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      setEmailVerified(Boolean(u?.emailVerified));
      if (u && u.emailVerified) {
        try {
          const p = await ensureUserProfile(u);
          setProfile(p);
        } catch (err) {
          notify(parseFirestoreErrorMessage(err), 'error');
        }
      } else {
        setProfile(null);
        setCaixinhas([]);
        setActiveCaixinhaId('');
      }
      setAuthReady(true);
    });
    return unsub;
  }, [notify]);

  const userEmail = (firebaseUser?.email || '').toLowerCase();
  const isMaster = userEmail === MASTER_EMAIL;

  // Auto-direcionar quem abriu link de convite (?convite=<id>) para o pré-cadastro
  useEffect(() => {
    if (!firebaseUser || !emailVerified || !profile || !invitedCaixinhaId || inviteAutoRouted) {
      return;
    }
    if (isMaster) {
      handleClearInvite();
      return;
    }
    if (caixinhas.some((c) => c.id === invitedCaixinhaId)) {
      setActiveCaixinhaId(invitedCaixinhaId);
      setSection('dashboard');
      handleClearInvite();
      return;
    }
    if (caixinhaDirectory.some((c) => c.id === invitedCaixinhaId)) {
      setSection('pre_register');
      setInviteAutoRouted(true);
    }
  }, [
    firebaseUser,
    emailVerified,
    profile,
    invitedCaixinhaId,
    inviteAutoRouted,
    isMaster,
    caixinhas,
    caixinhaDirectory,
    handleClearInvite,
  ]);

  const activeCaixinha = useMemo(
    () => caixinhas.find((c) => c.id === activeCaixinhaId) || caixinhas[0] || null,
    [caixinhas, activeCaixinhaId]
  );

  const isAdminOfActive = useMemo(() => {
    if (!activeCaixinha || !firebaseUser) return false;
    if (isMaster) return true;
    return (
      activeCaixinha.adminEmails.includes(userEmail) ||
      activeCaixinha.adminUids.includes(firebaseUser.uid)
    );
  }, [activeCaixinha, firebaseUser, isMaster, userEmail]);

  const importableCaixinhas = useMemo(() => {
    if (!activeCaixinha || !firebaseUser) return [];
    return caixinhas.filter(
      (c) =>
        c.id !== activeCaixinha.id &&
        (isMaster ||
          c.adminEmails.includes(userEmail) ||
          c.adminUids.includes(firebaseUser.uid))
    );
  }, [caixinhas, activeCaixinha, firebaseUser, isMaster, userEmail]);

  const currentMember = useMemo(() => {
    if (!userEmail) return null;
    return members.find((m) => m.email === userEmail) || null;
  }, [members, userEmail]);

  const availableUploadEntries = useMemo(() => {
    if (!activeCaixinha) return [];
    const miMap = computeMinInterestOffsetMap(members, ledger, loans, activeCaixinha.rules);
    return ledger.filter(
      (e) =>
        e.status !== 'paid' &&
        e.status !== 'in_review' &&
        e.status !== 'waived' &&
        !miMap.get(e.id)?.locked
    );
  }, [activeCaixinha, members, ledger, loans]);

  const perms = activeCaixinha?.adminPermissions;
  const canEditRules = isMaster || Boolean(isAdminOfActive && perms?.canEditRules);
  const canEditPix = isMaster || Boolean(isAdminOfActive && perms?.canEditPix);
  const canManageMembers = isMaster || Boolean(isAdminOfActive && perms?.canManageMembers);
  const canApproveReceipts = isMaster || Boolean(isAdminOfActive && perms?.canApproveReceipts);
  const canManageLoans = isMaster || Boolean(isAdminOfActive && perms?.canManageLoans);
  const canManageRaffles = isMaster || Boolean(isAdminOfActive && perms?.canManageRaffles);
  const canCloseCycle = isMaster || Boolean(isAdminOfActive && perms?.canCloseCycle);

  const refreshCaixinhas = useCallback(
    async (selectId?: string) => {
      if (!firebaseUser || !userEmail) return;
      setLoadingWorkspace(true);
      try {
        const [res, dir, myReqs] = await Promise.all([
          fetchAccessibleCaixinhas(userEmail, isMaster),
          fetchActiveCaixinhaDirectory().catch(() => [] as CaixinhaDirectoryItem[]),
          fetchMyJoinRequests(firebaseUser.uid).catch(() => [] as JoinRequest[]),
        ]);
        setCaixinhas(res.caixinhas);
        setAllMemberships(res.memberships);
        setCaixinhaDirectory(dir);
        setMyJoinRequests(myReqs);
        if (selectId && res.caixinhas.some((c) => c.id === selectId)) {
          setActiveCaixinhaId(selectId);
        } else if (res.caixinhas.length > 0) {
          setActiveCaixinhaId((prev) =>
            res.caixinhas.some((c) => c.id === prev) ? prev : res.caixinhas[0].id
          );
        }
        if (isMaster) {
          const [users, masterReqs] = await Promise.all([
            fetchAllUsersForMaster(),
            fetchAllJoinRequestsForMaster().catch(() => [] as JoinRequest[]),
          ]);
          setAllUsers(users);
          setAllJoinRequests(masterReqs);
        }
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [firebaseUser, userEmail, isMaster, notify]
  );

  useEffect(() => {
    if (firebaseUser && emailVerified && profile && (!profile.disabled || isMaster)) {
      refreshCaixinhas();
    }
  }, [firebaseUser, emailVerified, profile, isMaster, refreshCaixinhas]);

  const refreshActiveData = useCallback(async () => {
    if (!activeCaixinha || !userEmail) {
      setMembers([]);
      setLedger([]);
      setLoans([]);
      setSchedules([]);
      setRaffles([]);
      setReceipts([]);
      setActiveJoinRequests([]);
      return;
    }
    setLoadingWorkspace(true);
    try {
      const [bundle, recs, cxReqs] = await Promise.all([
        loadCaixinhaBundle(activeCaixinha.id, userEmail, isAdminOfActive),
        fetchReceipts(activeCaixinha.id, userEmail, isAdminOfActive),
        isAdminOfActive
          ? fetchJoinRequestsForCaixinha(activeCaixinha.id).catch(() => [] as JoinRequest[])
          : Promise.resolve([] as JoinRequest[]),
      ]);
      setMembers(bundle.members);
      setLedger(bundle.ledger);
      setLoans(bundle.loans);
      setSchedules(bundle.schedules);
      setRaffles(bundle.raffles);
      setReceipts(recs);
      setActiveJoinRequests(cxReqs);
    } catch (err) {
      notify(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [activeCaixinha, userEmail, isAdminOfActive, notify]);

  useEffect(() => {
    if (activeCaixinha) {
      refreshActiveData();
    }
  }, [activeCaixinha?.id, isAdminOfActive, refreshActiveData]);

  const handleEditJoinRequest = useCallback(
    async (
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
    ) => {
      try {
        await updateJoinRequestDetails(requestId, updates);
        notify('Pré-cadastro atualizado.');
        await Promise.all([refreshCaixinhas(activeCaixinha?.id), refreshActiveData()]);
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [activeCaixinha?.id, notify, refreshActiveData, refreshCaixinhas]
  );

  const handleApproveJoinRequest = useCallback(
    async (
      targetCaixinha: Caixinha,
      request: JoinRequest,
      overrides: {
        name: string;
        phone: string;
        role: MemberRole;
        quotas: number;
        pix1Type: PixKeyType;
        pix1Key: string;
        pix1Bank: string;
        pix2Type: PixKeyType;
        pix2Key: string;
        pix2Bank: string;
        notes: string;
        generateSchedule: boolean;
      }
    ) => {
      try {
        await approveJoinRequest(targetCaixinha, request, overrides);
        notify(`${overrides.name} aprovado(a) e vinculado(a) à caixinha "${targetCaixinha.name}"!`);
        await Promise.all([refreshCaixinhas(activeCaixinha?.id), refreshActiveData()]);
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [activeCaixinha?.id, notify, refreshActiveData, refreshCaixinhas]
  );

  const handleRejectJoinRequest = useCallback(
    async (requestId: string, reason: string) => {
      try {
        await rejectJoinRequest(requestId, reason);
        notify('Pré-cadastro recusado.');
        await Promise.all([refreshCaixinhas(activeCaixinha?.id), refreshActiveData()]);
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [activeCaixinha?.id, notify, refreshActiveData, refreshCaixinhas]
  );

  const handleReassignJoinRequest = useCallback(
    async (requestId: string, target: { id: string; name: string; year: number }) => {
      try {
        await reassignJoinRequestCaixinha(requestId, target);
        notify(`Pré-cadastro movido para "${target.name} (${target.year})".`);
        await Promise.all([refreshCaixinhas(activeCaixinha?.id), refreshActiveData()]);
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [activeCaixinha?.id, notify, refreshActiveData, refreshCaixinhas]
  );

  const handleDeleteJoinRequest = useCallback(
    async (requestId: string) => {
      try {
        await deleteJoinRequest(requestId);
        notify('Pré-cadastro excluído.');
        await Promise.all([refreshCaixinhas(activeCaixinha?.id), refreshActiveData()]);
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [activeCaixinha?.id, notify, refreshActiveData, refreshCaixinhas]
  );

  const pendingReceiptsCount = useMemo(
    () => receipts.filter((r) => r.status === 'pending').length,
    [receipts]
  );

  const pendingActiveJoinCount = useMemo(
    () => activeJoinRequests.filter((r) => r.status === 'pending').length,
    [activeJoinRequests]
  );

  const pendingAllJoinCount = useMemo(
    () => allJoinRequests.filter((r) => r.status === 'pending').length,
    [allJoinRequests]
  );

  const pendingScheduleAlertsCount = useMemo(() => {
    if (!activeCaixinha) return 0;
    const today = todayISO();
    return schedules.filter(
      (s) =>
        s.status === 'cancel_requested' ||
        isScheduleExpired(s, today, activeCaixinha.rules.dueDay)
    ).length;
  }, [schedules, activeCaixinha]);

  const handleExecuteReset = useCallback(
    async (request: ResetRequest, onProgress: (msg: string) => void) => {
      if (!firebaseUser || !isMaster) return;
      try {
        const res = await executeSystemReset({
          ...request,
          allCaixinhas: caixinhas,
          masterUid: firebaseUser.uid,
          onProgress,
        });
        if (request.mode === 'full') {
          setCaixinhas([]);
          setActiveCaixinhaId('');
          setAllMemberships([]);
          setAllJoinRequests([]);
          setActiveJoinRequests([]);
          setAllUsers((prev) =>
            prev.filter((u) => u.uid === firebaseUser.uid || u.email.toLowerCase() === MASTER_EMAIL)
          );
          setMembers([]);
          setLedger([]);
          setLoans([]);
          setSchedules([]);
          setRaffles([]);
          setReceipts([]);
          setSection('home');
          notify(`Sistema resetado com sucesso (${res.removedDocs} registros removidos).`);
        } else {
          notify(`Limpeza concluída (${res.removedDocs} registros removidos).`);
        }
        await refreshCaixinhas();
        if (request.mode === 'partial') {
          const deletedActive = request.caixinhaIdsToDelete?.includes(activeCaixinhaId);
          if (deletedActive) {
            setMembers([]);
            setLedger([]);
            setLoans([]);
            setSchedules([]);
            setRaffles([]);
            setReceipts([]);
            setSection('home');
          } else {
            await refreshActiveData();
          }
        }
      } catch (err) {
        notify(parseFirestoreErrorMessage(err), 'error');
      }
    },
    [firebaseUser, isMaster, caixinhas, activeCaixinhaId, notify, refreshCaixinhas, refreshActiveData]
  );

  const navItems: Array<{
    id: AppSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = useMemo(() => {
    const list: Array<{ id: AppSection; label: string; icon: React.ReactNode; badge?: number }> = [
      { id: 'home', label: 'Início', icon: <Home className="w-4 h-4" /> },
      { id: 'dashboard', label: 'Painel', icon: <LayoutDashboard className="w-4 h-4" /> },
    ];
    if (isAdminOfActive) {
      list.push({
        id: 'members',
        label: 'Participantes',
        icon: <Users className="w-4 h-4" />,
        badge: pendingActiveJoinCount > 0 ? pendingActiveJoinCount : undefined,
      });
    }
    list.push({ id: 'ledger', label: isAdminOfActive ? 'Lançamentos' : 'Meus pagamentos', icon: <ListChecks className="w-4 h-4" /> });
    list.push({
      id: 'receipts',
      label: 'Comprovantes',
      icon: <FileCheck2 className="w-4 h-4" />,
      badge: isAdminOfActive && pendingReceiptsCount > 0 ? pendingReceiptsCount : undefined,
    });
    list.push({
      id: 'loans',
      label: 'Empréstimos',
      icon: <Banknote className="w-4 h-4" />,
      badge:
        isAdminOfActive && canManageLoans && pendingScheduleAlertsCount > 0
          ? pendingScheduleAlertsCount
          : undefined,
    });
    list.push({ id: 'raffles', label: 'Rifas e sorteios', icon: <Ticket className="w-4 h-4" /> });
    if (isAdminOfActive) {
      list.push({ id: 'closing', label: 'Fechamento', icon: <Calculator className="w-4 h-4" /> });
      list.push({ id: 'settings', label: 'Configurações', icon: <Settings className="w-4 h-4" /> });
    }
    if (isMaster) {
      list.push({
        id: 'master_admins',
        label: 'Gestão de usuários',
        icon: <ShieldCheck className="w-4 h-4" />,
        badge: pendingAllJoinCount > 0 ? pendingAllJoinCount : undefined,
      });
    }
    if (!isMaster) {
      list.push({ id: 'pre_register', label: 'Pré-cadastro', icon: <UserPlus className="w-4 h-4" /> });
    }
    list.push({ id: 'my_profile', label: 'Meu PIX e perfil', icon: <KeyRound className="w-4 h-4" /> });
    list.push({ id: 'about', label: 'Sobre e orientações', icon: <Info className="w-4 h-4" /> });
    return list;
  }, [
    isAdminOfActive,
    isMaster,
    canManageLoans,
    pendingReceiptsCount,
    pendingActiveJoinCount,
    pendingAllJoinCount,
    pendingScheduleAlertsCount,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm text-slate-500 dark:text-slate-400">Carregando...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginView darkMode={darkMode} onToggleTheme={() => setDarkMode((d) => !d)} />;
  }

  if (!emailVerified) {
    return (
      <EmailVerificationView
        user={firebaseUser}
        onVerified={async (freshUser) => {
          setFirebaseUser(freshUser);
          setEmailVerified(true);
          try {
            const p = await ensureUserProfile(freshUser);
            setProfile(p);
          } catch (err) {
            notify(parseFirestoreErrorMessage(err), 'error');
          }
        }}
      />
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm text-slate-500 dark:text-slate-400">Carregando perfil...</div>
      </div>
    );
  }

  if (profile.disabled && !isMaster) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Acesso desativado
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Sua conta ({profile.email}) foi desativada pelo administrador do sistema. Seu histórico em caixinhas anteriores continua preservado. Para reativar o acesso, entre em contato com a administração.
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair da conta
          </button>
        </div>
      </div>
    );
  }

  const roleLabel = isMaster ? 'Master' : isAdminOfActive ? 'Administrador' : 'Participante';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 sticky top-0 h-screen">
        <button
          type="button"
          onClick={() => setSection('home')}
          className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <img
            src="/pwa-192x192.png"
            alt="Caixinha Fácil"
            className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-xs"
          />
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Caixinha Fácil
          </span>
        </button>

        {/* Seletor de caixinha */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-2">
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Caixinha ativa
          </label>
          {caixinhas.length > 0 ? (
            <select
              value={activeCaixinha?.id || ''}
              onChange={(e) => {
                setActiveCaixinhaId(e.target.value);
                setSection('dashboard');
              }}
              className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {caixinhas.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCaixinhaLabel(c.name, c.year, c.id)}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-xs text-slate-400">Nenhuma caixinha</div>
          )}
          {isMaster && (
            <button
              onClick={() => setCreateModalOpen(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar caixinha
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile.displayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {roleLabel} · {profile.email}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Claro' : 'Escuro'}
            </button>
            <button
              onClick={() => signOut(auth)}
              aria-label="Sair"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Caixinha Fácil"
                  className="w-7 h-7 rounded-lg object-cover shrink-0"
                />
                <span className="font-bold text-slate-900 dark:text-white">Caixinha Fácil</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2">
              {caixinhas.length > 0 && (
                <select
                  value={activeCaixinha?.id || ''}
                  onChange={(e) => {
                    setActiveCaixinhaId(e.target.value);
                    setSection('dashboard');
                  }}
                  className="w-full px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {caixinhas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCaixinhaLabel(c.name, c.year, c.id)}
                    </option>
                  ))}
                </select>
              )}
              {isMaster && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setCreateModalOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Criar caixinha
                </button>
              )}
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg ${
                    section === item.id
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="font-mono text-xs font-semibold text-amber-600">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <PWAInstallButton fullWidth label="Instalar aplicativo" />
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setDarkMode((d) => !d)}
                  className="flex-1 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  {darkMode ? 'Modo claro' : 'Modo escuro'}
                </button>
                <button
                  onClick={() => signOut(auth)}
                  className="flex-1 py-2 text-xs rounded-lg border border-red-200 dark:border-red-900 text-red-600"
                >
                  Sair
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {section === 'home'
                  ? 'Caixinha Fácil'
                  : activeCaixinha
                    ? activeCaixinha.name
                    : 'Caixinha Fácil'}
              </h1>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {section === 'home'
                  ? `Tela inicial · ${isMaster ? 'Master' : roleLabel}`
                  : activeCaixinha
                    ? `Ciclo ${activeCaixinha.year} · ${getCaixinhaCode(activeCaixinha.id)} · ${
                        activeCaixinha.status === 'active' ? 'Ativo' : 'Encerrado'
                      } · ${roleLabel}`
                    : roleLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeCaixinha && section !== 'home' && (
              <button
                type="button"
                onClick={() => setSimulatorOpen(true)}
                title="Abrir simulador rápido"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Simulador</span>
              </button>
            )}
            <PWAInstallButton />
            {isMaster && (
              <button
                onClick={() => setCreateModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova caixinha
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {pendingSharedFile && !sharedModalOpen && (
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 text-xs text-teal-900 dark:text-teal-200">
              <span>
                <strong>Comprovante recebido:</strong> {pendingSharedFile.name}.{' '}
                {section === 'home'
                  ? 'Abra a caixinha desejada para vincular ao lançamento.'
                  : 'Toque em Vincular para enviar para conferência.'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {activeCaixinha && section !== 'home' && (
                  <button
                    type="button"
                    onClick={() => {
                      const hasOpen = ledger.some(
                        (e) => e.status !== 'paid' && e.status !== 'in_review'
                      );
                      if (!hasOpen) {
                        notify(
                          'Não há lançamentos em aberto nesta caixinha para vincular o comprovante.',
                          'error'
                        );
                        return;
                      }
                      setSharedModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                  >
                    Vincular agora
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingSharedFile(null);
                    setSharedModalOpen(false);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 hover:bg-white/60 dark:hover:bg-slate-900/60 cursor-pointer"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}
          {section === 'home' ? (
            <HomeView
              profile={profile}
              isMaster={isMaster}
              userEmail={userEmail}
              userUid={firebaseUser.uid}
              caixinhas={caixinhas}
              activeCaixinhaId={activeCaixinha?.id || ''}
              allJoinRequests={allJoinRequests}
              myJoinRequests={myJoinRequests}
              onSelectCaixinha={(id) => {
                setActiveCaixinhaId(id);
                setSection('dashboard');
              }}
              onCreateCaixinha={() => setCreateModalOpen(true)}
              onNavigate={setSection}
            />
          ) : !activeCaixinha ? (
            section === 'my_profile' ? (
              <MyProfileView
                profile={profile}
                currentMember={null}
                onSave={async (data) => {
                  try {
                    await updateUserProfile(profile.uid, data);
                    setProfile({ ...profile, ...data });
                    notify('Perfil e chaves PIX salvos com sucesso.');
                  } catch (err) {
                    notify(parseFirestoreErrorMessage(err), 'error');
                  }
                }}
              />
            ) : section === 'about' ? (
              <AboutView />
            ) : !isMaster ? (
              <PreRegisterView
                profile={profile}
                directory={caixinhaDirectory}
                myRequests={myJoinRequests}
                invitedCaixinhaId={invitedCaixinhaId}
                onClearInvite={handleClearInvite}
                onSubmit={async (input) => {
                  try {
                    await createJoinRequest({
                      uid: profile.uid,
                      email: profile.email,
                      ...input,
                    });
                    setProfile({
                      ...profile,
                      displayName: input.name,
                      phone: input.phone,
                      pix1Type: input.pix1Type,
                      pix1Key: input.pix1Key,
                      pix1Bank: input.pix1Bank,
                      pix2Type: input.pix2Type,
                      pix2Key: input.pix2Key,
                      pix2Bank: input.pix2Bank,
                    });
                    notify('Pré-cadastro enviado! Aguarde a aprovação do administrador.');
                    await refreshCaixinhas();
                  } catch (err) {
                    notify(parseFirestoreErrorMessage(err), 'error');
                  }
                }}
                onUpdateOwn={handleEditJoinRequest}
              />
            ) : section === 'master_admins' && isMaster ? (
              <div className="space-y-6 max-w-4xl">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Gestão de usuários e reset
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma caixinha cadastrada no momento. Você ainda pode limpar pré-cadastros ou perfis de usuários remanescentes abaixo.
                  </p>
                </div>
                <SystemResetPanel
                  allCaixinhas={caixinhas}
                  userCountWithoutMaster={
                    allUsers.filter((u) => u.email.toLowerCase() !== MASTER_EMAIL.toLowerCase()).length
                  }
                  joinRequestCount={allJoinRequests.length}
                  masterEmail={MASTER_EMAIL}
                  onExecuteReset={handleExecuteReset}
                />
              </div>
            ) : (
              <div className="max-w-xl mx-auto mt-10 p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
                <img
                  src="/pwa-192x192.png"
                  alt="Caixinha Fácil"
                  className="w-12 h-12 rounded-xl object-cover mx-auto mb-4 shadow-sm"
                />
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Crie sua primeira caixinha
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  Configure o nome, o ano, as regras financeiras e comece a adicionar os
                  administradores e participantes.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    onClick={() => setCreateModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Criar caixinha
                  </button>
                  <button
                    onClick={() => setSection('about')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                    Sobre e orientações
                  </button>
                </div>
              </div>
            )
          ) : loadingWorkspace && members.length === 0 && section !== 'my_profile' && section !== 'about' && section !== 'pre_register' ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-20 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
            </div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  caixinha={activeCaixinha}
                  isAdminView={isAdminOfActive}
                  canEditPix={canEditPix}
                  authorName={profile.displayName || userEmail}
                  currentMember={currentMember}
                  members={members}
                  ledger={ledger}
                  loans={loans}
                  schedules={schedules}
                  raffles={raffles}
                  receipts={receipts}
                  onNavigate={setSection}
                  onOpenSchedules={() => {
                    setLoansTab('schedules');
                    setSection('loans');
                  }}
                  onEditPix={() => setSection('settings')}
                  onOpenSimulator={() => setSimulatorOpen(true)}
                  onOpenInvite={isAdminOfActive ? () => setInviteModalOpen(true) : undefined}
                  onSaveNotice={async (notice: CaixinhaNotice) => {
                    try {
                      await updateCaixinha(activeCaixinha.id, { notice });
                      notify(notice.text ? 'Aviso publicado no quadro.' : 'Aviso removido.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onUploadReceiptForEntry={(entry) => setUploadEntry(entry)}
                  onNotify={(msg) => notify(msg)}
                />
              )}

              {section === 'members' && isAdminOfActive && (
                <MembersView
                  caixinha={activeCaixinha}
                  allCaixinhas={isMaster ? caixinhas : undefined}
                  importableCaixinhas={importableCaixinhas}
                  isMaster={isMaster}
                  canManageMembers={canManageMembers}
                  members={members}
                  joinRequests={activeJoinRequests}
                  ledger={ledger}
                  loans={loans}
                  raffles={raffles}
                  onNotify={(msg) => notify(msg)}
                  onEditJoinRequest={handleEditJoinRequest}
                  onApproveJoinRequest={handleApproveJoinRequest}
                  onRejectJoinRequest={handleRejectJoinRequest}
                  onReassignJoinRequest={isMaster ? handleReassignJoinRequest : undefined}
                  onDeleteJoinRequest={isMaster ? handleDeleteJoinRequest : undefined}
                  onAddMember={async (input) => {
                    try {
                      await addMemberToCaixinha(activeCaixinha, input);
                      notify(`${input.name} cadastrado(a) com sucesso.`);
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onImportMembers={async (items, options, sourceLabel) => {
                    const result = await importMembersFromCaixinha(activeCaixinha, items, options);
                    if (result.imported > 0) {
                      const label =
                        result.imported === 1
                          ? '1 participante importado'
                          : `${result.imported} participantes importados`;
                      const suffix =
                        result.failed > 0 ? ` (${result.failed} não puderam ser importados).` : '.';
                      notify(`${label} de ${sourceLabel}${suffix}`, result.failed > 0 ? 'error' : 'success');
                      await refreshActiveData();
                    } else if (result.failed > 0) {
                      notify(
                        parseFirestoreErrorMessage(result.lastError || 'Erro ao importar participantes.'),
                        'error'
                      );
                    }
                  }}
                  onUpdateMember={async (member, updates) => {
                    try {
                      await updateMemberInCaixinha(activeCaixinha, member, updates, isMaster);
                      notify('Cadastro atualizado.');
                      await refreshCaixinhas(activeCaixinha.id);
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onGenerateSchedule={async (member) => {
                    try {
                      await generateScheduleForMember(activeCaixinha, member);
                      notify(`Cronograma gerado para ${member.name}.`);
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onDeleteMember={async (member) => {
                    try {
                      await deleteMemberDoc(activeCaixinha, member);
                      notify(`${member.name} removido(a).`);
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'ledger' && (
                <LedgerView
                  caixinha={activeCaixinha}
                  isAdminView={isAdminOfActive}
                  isMaster={isMaster}
                  members={members}
                  ledger={ledger}
                  loans={loans}
                  onUploadReceipt={(entry) => setUploadEntry(entry)}
                  onNotify={(msg) => notify(msg)}
                  onMarkPaid={async (entry, amount, paidDate) => {
                    try {
                      await markLedgerEntryPaid(activeCaixinha.id, entry, amount, paidDate);
                      notify('Baixa registrada com sucesso.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onWaiveEntry={async (entry, reason) => {
                    try {
                      await waiveLedgerEntry(
                        activeCaixinha.id,
                        entry,
                        reason,
                        firebaseUser.uid,
                        profile?.displayName || firebaseUser.displayName || firebaseUser.email || 'Administrador'
                      );
                      notify('Débito perdoado e registrado para auditoria.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                      throw err;
                    }
                  }}
                  onRevertWaive={async (entry) => {
                    try {
                      await revertWaivedLedgerEntry(activeCaixinha.id, entry);
                      notify('Perdão revertido pelo Master.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onAddCustomEntry={async (input) => {
                    try {
                      await addCustomLedgerEntry(activeCaixinha.id, {
                        memberId: input.member.id,
                        memberName: input.member.name,
                        memberEmail: input.member.email,
                        type: input.type,
                        referenceMonth: input.month,
                        referenceYear: input.year,
                        label: input.label,
                        dueDate: input.dueDate,
                        expectedAmount: input.expectedAmount,
                        paidAmount: input.paidAmount,
                        paidDate: input.paidAmount > 0 ? input.dueDate : '',
                        loanId: input.loanId,
                      });
                      notify('Lançamento adicionado.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'receipts' && (
                <ReceiptsView
                  isAdminView={isAdminOfActive}
                  canApprove={canApproveReceipts}
                  receipts={receipts}
                  onReview={async (receipt, decision, reason) => {
                    try {
                      await reviewReceipt(activeCaixinha.id, receipt, decision, reason);
                      notify(
                        decision === 'approved'
                          ? 'Comprovante aprovado e baixa efetuada.'
                          : 'Comprovante recusado.'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'loans' && (
                <LoansView
                  caixinha={activeCaixinha}
                  isAdminView={isAdminOfActive}
                  canManageLoans={canManageLoans}
                  currentMember={currentMember}
                  members={members}
                  ledger={ledger}
                  loans={loans}
                  schedules={schedules}
                  initialTab={loansTab}
                  onTabChange={setLoansTab}
                  onOpenSimulator={() => setSimulatorOpen(true)}
                  onCreateLoan={async (member, input) => {
                    try {
                      await createLoan(activeCaixinha, member, input);
                      const count = calculateLoanInterestSchedule(
                        input.loanDate,
                        activeCaixinha.rules
                      ).length;
                      notify(
                        count > 0
                          ? `Empréstimo registrado e ${count} parcela${count === 1 ? '' : 's'} de juros gerada${count === 1 ? '' : 's'}.`
                          : 'Empréstimo registrado (nenhuma parcela de juros antes da data de quitação).'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onNotify={notify}
                  onSubmitAmortization={async (loan, input) => {
                    try {
                      const res = await submitLoanAmortization(activeCaixinha, loan, input);
                      if (!res.approved) {
                        notify(
                          'Pagamento enviado com comprovante! Aguardando aprovação em Lançamentos e Comprovantes.'
                        );
                      } else if (res.settled) {
                        notify(
                          res.removedFutureEntries > 0
                            ? `Empréstimo quitado! ${res.removedFutureEntries} parcela(s) futura(s) de juros removida(s).`
                            : 'Empréstimo quitado e refletido em Lançamentos!'
                        );
                      } else if (res.updatedFutureEntries > 0) {
                        notify(
                          `Amortização aprovada! ${res.updatedFutureEntries} parcela(s) futura(s) de juros recalculada(s).`
                        );
                      } else {
                        notify('Amortização aprovada e refletida em Lançamentos.');
                      }
                      await refreshActiveData();
                    } catch (err) {
                      const msg = parseFirestoreErrorMessage(err);
                      notify(msg, 'error');
                      throw new Error(msg);
                    }
                  }}
                  onSyncMissingInterest={async () => {
                    try {
                      const created = await syncActiveLoansInterestEntries(
                        activeCaixinha,
                        loans,
                        ledger
                      );
                      notify(
                        created > 0
                          ? `${created} parcela${created === 1 ? '' : 's'} de juros gerada${created === 1 ? '' : 's'} para empréstimos ativos.`
                          : 'Todos os empréstimos ativos já estão com os juros completos.'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onCreateSchedule={async (member, input) => {
                    try {
                      await createLoanSchedule(activeCaixinha, member, input);
                      notify('Agendamento registrado.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onRequestWithdrawSchedule={async (sch) => {
                    try {
                      await requestScheduleWithdrawal(activeCaixinha.id, sch.id);
                      notify(
                        'Desistência solicitada! O administrador irá definir a forma de cobrança da multa.'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onReschedule={async (sch, newTargetDate) => {
                    try {
                      await rescheduleLoanSchedule(activeCaixinha.id, sch.id, newTargetDate);
                      notify('Agendamento reagendado com sucesso.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onCancelExpiredSchedule={async (sch) => {
                    try {
                      await cancelExpiredScheduleWithoutPenalty(activeCaixinha.id, sch.id);
                      notify('Agendamento expirado cancelado sem multa.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onCancelSchedule={async (sch, member, convert) => {
                    try {
                      await cancelLoanSchedule(activeCaixinha, sch, member, convert);
                      notify(
                        convert
                          ? 'Multa convertida em empréstimo.'
                          : 'Multa lançada no extrato do cotista.'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onConvertSchedule={async (sch, member, loanDate) => {
                    try {
                      await convertScheduleToLoan(activeCaixinha, sch, member, loanDate);
                      const count = calculateLoanInterestSchedule(
                        loanDate || sch.targetDate || '',
                        activeCaixinha.rules
                      ).length;
                      notify(
                        count > 0
                          ? `Agendamento efetivado e ${count} parcela${count === 1 ? '' : 's'} de juros gerada${count === 1 ? '' : 's'}.`
                          : 'Agendamento efetivado como empréstimo (nenhuma parcela de juros antes da quitação).'
                      );
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'raffles' && (
                <RafflesView
                  caixinha={activeCaixinha}
                  isAdminView={isAdminOfActive}
                  canManageRaffles={canManageRaffles}
                  members={members}
                  raffles={raffles}
                  onCreateRaffle={async (input) => {
                    try {
                      await createRaffle(
                        activeCaixinha,
                        input,
                        members.filter((m) => m.status === 'active')
                      );
                      notify('Rifa criada com sucesso.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onAddWinner={async (raffle, winner) => {
                    try {
                      await addRaffleWinner(activeCaixinha.id, raffle, winner);
                      notify(`Ganhador ${winner.memberName} registrado!`);
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'closing' && isAdminOfActive && (
                <ClosingView
                  caixinha={activeCaixinha}
                  isAdminView={isAdminOfActive}
                  canCloseCycle={canCloseCycle}
                  members={members}
                  ledger={ledger}
                  loans={loans}
                  raffles={raffles}
                  onOpenSimulator={() => setSimulatorOpen(true)}
                  onNotify={(msg) => notify(msg)}
                  onCloseCycle={async () => {
                    try {
                      await updateCaixinha(activeCaixinha.id, { status: 'closed' });
                      notify('Ciclo encerrado.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'settings' && isAdminOfActive && (
                <SettingsView
                  caixinha={activeCaixinha}
                  canEditRules={canEditRules}
                  canEditPix={canEditPix}
                  isMaster={isMaster}
                  onSave={async (payload) => {
                    try {
                      await updateCaixinha(activeCaixinha.id, payload);
                      notify('Configurações salvas.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onDeleteCaixinha={async () => {
                    try {
                      await deleteCaixinhaDeep(activeCaixinha.id);
                      notify('Caixinha excluída.');
                      await refreshCaixinhas();
                      setSection('home');
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'master_admins' && isMaster && (
                <MasterAdminsView
                  caixinha={activeCaixinha}
                  allCaixinhas={caixinhas}
                  masterEmail={MASTER_EMAIL}
                  allUsers={allUsers}
                  allMemberships={allMemberships}
                  allJoinRequests={allJoinRequests}
                  onNotify={(msg) => notify(msg)}
                  onEditJoinRequest={handleEditJoinRequest}
                  onApproveJoinRequest={handleApproveJoinRequest}
                  onRejectJoinRequest={handleRejectJoinRequest}
                  onReassignJoinRequest={handleReassignJoinRequest}
                  onDeleteJoinRequest={handleDeleteJoinRequest}
                  onSavePermissions={async (adminPermissions) => {
                    try {
                      await updateCaixinha(activeCaixinha.id, { adminPermissions });
                      notify('Permissões atualizadas.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onUpdateAdminEmails={async (adminEmails) => {
                    try {
                      await updateCaixinha(activeCaixinha.id, { adminEmails });
                      notify('Lista de administradores atualizada.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onUpdateUserProfile={async (user, updates, linkToCaixinha) => {
                    try {
                      await updateUserProfile(user.uid, updates);
                      setAllUsers((prev) =>
                        prev.map((u) => (u.uid === user.uid ? { ...u, ...updates } : u))
                      );
                      if (linkToCaixinha) {
                        await addMemberToCaixinha(linkToCaixinha.caixinha, {
                          name: updates.displayName,
                          email: user.email,
                          phone: updates.phone,
                          role: linkToCaixinha.role,
                          quotas: linkToCaixinha.quotas,
                          pix1Type: updates.pix1Type,
                          pix1Key: updates.pix1Key,
                          pix1Bank: updates.pix1Bank,
                          pix2Type: updates.pix2Type,
                          pix2Key: updates.pix2Key,
                          pix2Bank: updates.pix2Bank,
                          generateSchedule: linkToCaixinha.generateSchedule,
                        });
                        await refreshCaixinhas(activeCaixinha.id);
                        if (linkToCaixinha.caixinha.id === activeCaixinha.id) {
                          await refreshActiveData();
                        }
                        notify(
                          `${updates.displayName} atualizado e vinculado a "${linkToCaixinha.caixinha.name} (${linkToCaixinha.caixinha.year})".`
                        );
                      } else {
                        notify(`Cadastro base de ${user.displayName || user.email} atualizado.`);
                      }
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onToggleUserDisabled={async (user, disabled) => {
                    try {
                      const disabledAt = await setUserProfileDisabled(user.uid, disabled);
                      setAllUsers((prev) =>
                        prev.map((u) => (u.uid === user.uid ? { ...u, disabled, disabledAt } : u))
                      );
                      notify(
                        disabled
                          ? `Acesso de ${user.email} desativado.`
                          : `Acesso de ${user.email} reativado.`
                      );
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onDeleteUserProfile={async (user) => {
                    try {
                      await deleteUserProfile(user.uid);
                      setAllUsers((prev) => prev.filter((u) => u.uid !== user.uid));
                      notify(`Perfil de ${user.email} removido da lista.`);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onExecuteReset={handleExecuteReset}
                />
              )}

              {section === 'my_profile' && (
                <MyProfileView
                  profile={profile}
                  currentMember={currentMember}
                  onSave={async (data) => {
                    try {
                      await updateUserProfile(profile.uid, data);
                      setProfile({ ...profile, ...data });
                      if (currentMember) {
                        await updateOwnMemberPix(activeCaixinha.id, currentMember.id, {
                          phone: data.phone,
                          pix1Type: data.pix1Type,
                          pix1Key: data.pix1Key,
                          pix1Bank: data.pix1Bank,
                          pix2Type: data.pix2Type,
                          pix2Key: data.pix2Key,
                          pix2Bank: data.pix2Bank,
                        });
                      }
                      notify('Perfil e chaves PIX atualizados.');
                      await refreshActiveData();
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                />
              )}

              {section === 'pre_register' && (
                <PreRegisterView
                  profile={profile}
                  directory={caixinhaDirectory}
                  myRequests={myJoinRequests}
                  invitedCaixinhaId={invitedCaixinhaId}
                  onClearInvite={handleClearInvite}
                  onSubmit={async (input) => {
                    try {
                      await createJoinRequest({
                        uid: profile.uid,
                        email: profile.email,
                        ...input,
                      });
                      setProfile({
                        ...profile,
                        displayName: input.name,
                        phone: input.phone,
                        pix1Type: input.pix1Type,
                        pix1Key: input.pix1Key,
                        pix1Bank: input.pix1Bank,
                        pix2Type: input.pix2Type,
                        pix2Key: input.pix2Key,
                        pix2Bank: input.pix2Bank,
                      });
                      notify('Pré-cadastro enviado! Aguarde a aprovação do administrador.');
                      await refreshCaixinhas(activeCaixinha.id);
                    } catch (err) {
                      notify(parseFirestoreErrorMessage(err), 'error');
                    }
                  }}
                  onUpdateOwn={handleEditJoinRequest}
                />
              )}

              {section === 'about' && <AboutView />}
            </>
          )}
        </main>
      </div>

      <CreateCaixinhaModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={async (data) => {
          const newId = await createCaixinha({
            ...data,
            creatorUid: firebaseUser.uid,
            creatorEmail: userEmail,
            creatorName: profile.displayName,
          });
          notify(`Caixinha "${data.name}" criada com sucesso!`);
          await refreshCaixinhas(newId);
          setSection('members');
        }}
      />

      {activeCaixinha && (
        <>
          <UploadReceiptModal
            open={Boolean(uploadEntry) || sharedModalOpen}
            entry={uploadEntry}
            availableEntries={availableUploadEntries}
            initialFile={sharedModalOpen && !uploadEntry ? pendingSharedFile : null}
            caixinha={activeCaixinha}
            onClose={() => {
              setUploadEntry(null);
              if (sharedModalOpen) {
                setSharedModalOpen(false);
                setPendingSharedFile(null);
              }
            }}
            onNotify={notify}
            onSubmit={async (entry, input) => {
              await submitPaymentReceipt(activeCaixinha.id, entry, input);
              setPendingSharedFile(null);
              setSharedModalOpen(false);
              notify('Comprovante enviado para conferência!');
              await refreshActiveData();
            }}
          />
          <SimulatorModal
            open={simulatorOpen}
            caixinha={activeCaixinha}
            members={members}
            ledger={ledger}
            loans={loans}
            raffles={raffles}
            defaultTab={section === 'closing' ? 'closing' : 'loan'}
            onClose={() => setSimulatorOpen(false)}
          />
          <InviteLinkModal
            open={inviteModalOpen}
            caixinha={activeCaixinha}
            onClose={() => setInviteModalOpen(false)}
            onNotify={(msg) => notify(msg)}
          />
        </>
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
