import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdminPermissions,
  Caixinha,
  CaixinhaDirectoryItem,
  CaixinhaRules,
  CaixinhaStatus,
  DEFAULT_ADMIN_PERMISSIONS,
  EMPTY_OFFICIAL_PIX,
  JoinRequest,
  LedgerEntry,
  Loan,
  LoanSchedule,
  Member,
  MemberRole,
  MemberStatus,
  Membership,
  OfficialPix,
  PaymentMethod,
  PixKeyType,
  Raffle,
  RaffleWinner,
  UserProfile,
} from '../types';
import { auth, db, handleFirestoreError, MASTER_EMAIL, OperationType } from './firebase';
import {
  buildIsoDate,
  calculateFirstInterestDueDate,
  calculateLoanInterestSchedule,
  generateSafeId,
  getMemberDocId,
  getMembershipDocId,
  MONTH_NAMES,
  normalizeEmail,
  todayISO,
} from './finance';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
}): Promise<UserProfile> {
  const email = normalizeEmail(firebaseUser.email || '');
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const isMasterUser = email === MASTER_EMAIL;
    const payload = stripUndefined({
      uid: firebaseUser.uid,
      displayName: (firebaseUser.displayName || email.split('@')[0] || 'Usuário').slice(0, 120),
      email,
      globalRole: isMasterUser ? 'master' : 'user',
      pix1Type: '' as PixKeyType,
      pix1Key: '',
      pix1Bank: '',
      pix2Type: '' as PixKeyType,
      pix2Key: '',
      pix2Bank: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(ref, payload);
    const fresh = await getDoc(ref);
    return fresh.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    phone?: string;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      stripUndefined({
        displayName: updates.displayName.trim().slice(0, 120),
        phone: (updates.phone || '').trim().slice(0, 30),
        pix1Type: updates.pix1Type,
        pix1Key: updates.pix1Key.trim().slice(0, 140),
        pix1Bank: updates.pix1Bank.trim().slice(0, 80),
        pix2Type: updates.pix2Type,
        pix2Key: updates.pix2Key.trim().slice(0, 140),
        pix2Bank: updates.pix2Bank.trim().slice(0, 80),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsersForMaster(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function deleteUserProfile(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function setUserProfileDisabled(uid: string, disabled: boolean): Promise<string> {
  const path = `users/${uid}`;
  const disabledAt = disabled ? new Date().toISOString() : '';
  try {
    await updateDoc(doc(db, 'users', uid), {
      disabled,
      disabledAt,
      updatedAt: serverTimestamp(),
    });
    return disabledAt;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAccessibleCaixinhas(
  email: string,
  isMasterUser: boolean
): Promise<{ caixinhas: Caixinha[]; memberships: Membership[] }> {
  const norm = normalizeEmail(email);
  try {
    const membershipQ = isMasterUser
      ? query(collection(db, 'memberships'), limit(100))
      : query(collection(db, 'memberships'), where('email', '==', norm), limit(50));
    const mSnap = await getDocs(membershipQ);
    const memberships = mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Membership, 'id'>) }));

    if (isMasterUser) {
      const cSnap = await getDocs(query(collection(db, 'caixinhas'), limit(50)));
      const caixinhas = cSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Caixinha, 'id'>) }))
        .sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
      // Mantém o catálogo leve de seleção de pré-cadastro sincronizado para caixinhas já existentes
      syncCaixinhaDirectory(caixinhas).catch(() => {});
      return { caixinhas, memberships };
    }

    const uniqueIds = Array.from(new Set(memberships.map((m) => m.caixinhaId)));
    const fetched: Caixinha[] = [];
    for (const cid of uniqueIds) {
      try {
        const cSnap = await getDoc(doc(db, 'caixinhas', cid));
        if (cSnap.exists()) {
          fetched.push({ id: cSnap.id, ...(cSnap.data() as Omit<Caixinha, 'id'>) });
        }
      } catch {
        // skip inaccessible
      }
    }
    fetched.sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
    return { caixinhas: fetched, memberships };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'caixinhas');
  }
}

export async function syncCaixinhaDirectory(caixinhas: Caixinha[]): Promise<void> {
  if (caixinhas.length === 0) return;
  try {
    const dSnap = await getDocs(query(collection(db, 'caixinhaDirectory'), limit(100)));
    const existing = new Map<string, { name: string; year: number; status: CaixinhaStatus }>();
    dSnap.docs.forEach((d) => {
      const data = d.data() as Omit<CaixinhaDirectoryItem, 'id'>;
      existing.set(d.id, { name: data.name, year: data.year, status: data.status });
    });

    const batch = writeBatch(db);
    let dirty = false;
    const now = serverTimestamp();

    for (const c of caixinhas) {
      const cur = existing.get(c.id);
      if (!cur || cur.name !== c.name || cur.year !== c.year || cur.status !== c.status) {
        batch.set(doc(db, 'caixinhaDirectory', c.id), {
          name: c.name.trim().slice(0, 120),
          year: c.year,
          status: c.status,
          updatedAt: now,
        });
        dirty = true;
      }
    }

    if (dirty) {
      await batch.commit();
    }
  } catch {
    // non-fatal background sync
  }
}

export async function fetchActiveCaixinhaDirectory(): Promise<CaixinhaDirectoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'caixinhaDirectory'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CaixinhaDirectoryItem, 'id'>) }))
      .filter((c) => c.status === 'active')
      .sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'caixinhaDirectory');
  }
}

export async function createCaixinha(input: {
  name: string;
  year: number;
  rules: CaixinhaRules;
  officialPix: OfficialPix;
  adminPermissions?: AdminPermissions;
  creatorUid: string;
  creatorEmail: string;
  creatorName: string;
}): Promise<string> {
  const id = generateSafeId('cx');
  const normEmail = normalizeEmail(input.creatorEmail);
  const path = `caixinhas/${id}`;
  const cleanName = input.name.trim().slice(0, 120);
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(doc(db, 'caixinhas', id), {
      name: cleanName,
      year: input.year,
      status: 'active' as CaixinhaStatus,
      createdBy: input.creatorUid,
      adminUids: [input.creatorUid],
      adminEmails: [normEmail],
      adminPermissions: input.adminPermissions || DEFAULT_ADMIN_PERMISSIONS,
      rules: input.rules,
      officialPix: {
        ...EMPTY_OFFICIAL_PIX,
        ...input.officialPix,
      },
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'caixinhaDirectory', id), {
      name: cleanName,
      year: input.year,
      status: 'active' as CaixinhaStatus,
      updatedAt: now,
    });
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCaixinha(
  caixinhaId: string,
  payload: Partial<{
    name: string;
    year: number;
    status: CaixinhaStatus;
    rules: CaixinhaRules;
    officialPix: OfficialPix;
    notice: NonNullable<Caixinha['notice']>;
    adminPermissions: AdminPermissions;
    adminEmails: string[];
    adminUids: string[];
  }>
): Promise<void> {
  const path = `caixinhas/${caixinhaId}`;
  try {
    const now = serverTimestamp();
    await updateDoc(
      doc(db, 'caixinhas', caixinhaId),
      stripUndefined({
        ...payload,
        updatedAt: now,
      })
    );
    if (payload.name !== undefined || payload.year !== undefined || payload.status !== undefined) {
      try {
        const snap = await getDoc(doc(db, 'caixinhas', caixinhaId));
        if (snap.exists()) {
          const data = snap.data() as Omit<Caixinha, 'id'>;
          await setDoc(doc(db, 'caixinhaDirectory', caixinhaId), {
            name: data.name.trim().slice(0, 120),
            year: data.year,
            status: data.status,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // non-fatal directory sync
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCaixinhaDoc(caixinhaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'caixinhas', caixinhaId));
    try {
      await deleteDoc(doc(db, 'caixinhaDirectory', caixinhaId));
    } catch {
      // ignore if not present
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `caixinhas/${caixinhaId}`);
  }
}

export async function loadCaixinhaBundle(
  caixinhaId: string,
  email: string,
  isAdminView: boolean
): Promise<{
  members: Member[];
  ledger: LedgerEntry[];
  loans: Loan[];
  schedules: LoanSchedule[];
  raffles: Raffle[];
}> {
  const norm = normalizeEmail(email);
  try {
    const membersQ = isAdminView
      ? query(collection(db, 'caixinhas', caixinhaId, 'members'), limit(200))
      : query(
          collection(db, 'caixinhas', caixinhaId, 'members'),
          where('email', '==', norm),
          limit(10)
        );
    const ledgerQ = isAdminView
      ? query(collection(db, 'caixinhas', caixinhaId, 'ledger'), limit(1000))
      : query(
          collection(db, 'caixinhas', caixinhaId, 'ledger'),
          where('memberEmail', '==', norm),
          limit(200)
        );
    const loansQ = isAdminView
      ? query(collection(db, 'caixinhas', caixinhaId, 'loans'), limit(300))
      : query(
          collection(db, 'caixinhas', caixinhaId, 'loans'),
          where('memberEmail', '==', norm),
          limit(100)
        );
    const schedulesQ = isAdminView
      ? query(collection(db, 'caixinhas', caixinhaId, 'schedules'), limit(200))
      : query(
          collection(db, 'caixinhas', caixinhaId, 'schedules'),
          where('memberEmail', '==', norm),
          limit(50)
        );
    const rafflesQ = query(collection(db, 'caixinhas', caixinhaId, 'raffles'), limit(50));

    const [mSnap, lSnap, loanSnap, sSnap, rSnap] = await Promise.all([
      getDocs(membersQ),
      getDocs(ledgerQ),
      getDocs(loansQ),
      getDocs(schedulesQ),
      getDocs(rafflesQ),
    ]);

    return {
      members: mSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      ledger: lSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.memberName.localeCompare(b.memberName)),
      loans: loanSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Loan, 'id'>) }))
        .sort((a, b) => b.loanDate.localeCompare(a.loanDate)),
      schedules: sSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LoanSchedule, 'id'>) }))
        .sort((a, b) => b.targetYear - a.targetYear || b.targetMonth - a.targetMonth),
      raffles: rSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Raffle, 'id'>) }))
        .sort((a, b) => a.year - b.year || a.month - b.month),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `caixinhas/${caixinhaId}`);
  }
}

export async function generateScheduleForMember(
  caixinha: Caixinha,
  member: Pick<Member, 'id' | 'name' | 'email' | 'quotas'>
): Promise<void> {
  if (member.quotas <= 0) return;
  const rules = caixinha.rules;
  const now = serverTimestamp();

  // Busca lançamentos já existentes para não sobrescrever createdAt nem pagamentos já feitos
  const existingIds = new Set<string>();
  try {
    const snap = await getDocs(
      query(
        collection(db, 'caixinhas', caixinha.id, 'ledger'),
        where('memberId', '==', member.id),
        limit(500)
      )
    );
    snap.docs.forEach((d) => existingIds.add(d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `caixinhas/${caixinha.id}/ledger`);
  }

  const batch = writeBatch(db);
  let hasWrites = false;

  // 1. Mensalidades (1 por mês, multiplicada pelas cotas)
  for (let i = 0; i < rules.installmentCount; i++) {
    const totalMonthIndex = rules.startMonth - 1 + i;
    const year = caixinha.year + Math.floor(totalMonthIndex / 12);
    const month = (totalMonthIndex % 12) + 1;
    const dueDate = buildIsoDate(year, month, rules.dueDay);
    const entryId = `inst_${member.id}_${year}_${String(month).padStart(2, '0')}`;
    if (existingIds.has(entryId)) continue;
    const ref = doc(db, 'caixinhas', caixinha.id, 'ledger', entryId);
    batch.set(ref, {
      memberId: member.id,
      memberName: member.name,
      memberEmail: normalizeEmail(member.email),
      type: 'installment',
      referenceMonth: month,
      referenceYear: year,
      quotaIndex: 0,
      label: `Mensalidade ${MONTH_NAMES[month - 1]}/${year} (${member.quotas} ${member.quotas === 1 ? 'cota' : 'cotas'})`,
      dueDate,
      expectedAmount: Number((rules.installmentAmount * member.quotas).toFixed(2)),
      paidAmount: 0,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    hasWrites = true;
  }

  // 2. Meta mínima de juros (parcelas configuráveis)
  const totalMinInt = rules.minInterestPerQuota * member.quotas;
  if (totalMinInt > 0 && rules.minInterestInstallmentCount > 0) {
    const perParcel = Number((totalMinInt / rules.minInterestInstallmentCount).toFixed(2));
    for (let i = 0; i < rules.minInterestInstallmentCount; i++) {
      const dueDate =
        rules.minInterestDueDates[i] ||
        buildIsoDate(caixinha.year, Math.min(12, Math.round(((i + 1) * 12) / rules.minInterestInstallmentCount)), rules.dueDay);
      const [yStr, mStr] = dueDate.split('-');
      const refYear = Number(yStr) || caixinha.year;
      const refMonth = Number(mStr) || 6;
      const entryId = `minint_${member.id}_${i + 1}`;
      if (existingIds.has(entryId)) continue;
      const ref = doc(db, 'caixinhas', caixinha.id, 'ledger', entryId);
      const amount =
        i === rules.minInterestInstallmentCount - 1
          ? Number((totalMinInt - perParcel * (rules.minInterestInstallmentCount - 1)).toFixed(2))
          : perParcel;
      batch.set(ref, {
        memberId: member.id,
        memberName: member.name,
        memberEmail: normalizeEmail(member.email),
        type: 'min_interest',
        referenceMonth: refMonth,
        referenceYear: refYear,
        quotaIndex: i + 1,
        label: `Meta de Juros ${i + 1}/${rules.minInterestInstallmentCount}`,
        dueDate,
        expectedAmount: amount,
        paidAmount: 0,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      hasWrites = true;
    }
  }

  // 3. Rifas programadas
  if (rules.raffleAmount > 0 && rules.raffleMonths.length > 0) {
    for (const m of rules.raffleMonths) {
      if (m < 1 || m > 12) continue;
      const dueDate = buildIsoDate(caixinha.year, m, rules.dueDay);
      const entryId = `raffle_${member.id}_${caixinha.year}_${String(m).padStart(2, '0')}`;
      if (existingIds.has(entryId)) continue;
      const ref = doc(db, 'caixinhas', caixinha.id, 'ledger', entryId);
      batch.set(ref, {
        memberId: member.id,
        memberName: member.name,
        memberEmail: normalizeEmail(member.email),
        type: 'raffle',
        referenceMonth: m,
        referenceYear: caixinha.year,
        quotaIndex: 0,
        label: `Rifa ${MONTH_NAMES[m - 1]}/${caixinha.year} (${member.quotas} ${member.quotas === 1 ? 'cota' : 'cotas'})`,
        dueDate,
        expectedAmount: Number((rules.raffleAmount * member.quotas).toFixed(2)),
        paidAmount: 0,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
      hasWrites = true;
    }
  }

  if (!hasWrites) return;

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/ledger`);
  }
}

export async function addMemberToCaixinha(
  caixinha: Caixinha,
  input: {
    name: string;
    email: string;
    phone?: string;
    role: MemberRole;
    quotas: number;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
    notes?: string;
    generateSchedule: boolean;
  }
): Promise<Member> {
  const normEmail = normalizeEmail(input.email);
  const memberId = getMemberDocId(normEmail);
  const memberRef = doc(db, 'caixinhas', caixinha.id, 'members', memberId);
  const msId = normEmail ? getMembershipDocId(caixinha.id, memberId) : '';
  const msRef = normEmail ? doc(db, 'memberships', msId) : null;

  // Verifica se membro/vínculo já existe para evitar sobrescrever createdAt (o que gerava PERMISSION_DENIED)
  let memberExists = false;
  let existingRole: MemberRole = input.role;
  let msExists = false;
  try {
    const mSnap = await getDoc(memberRef);
    memberExists = mSnap.exists();
    if (memberExists) {
      existingRole = ((mSnap.data() as Partial<Member>)?.role || 'member') as MemberRole;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `caixinhas/${caixinha.id}/members/${memberId}`);
  }
  if (msRef) {
    try {
      const msSnap = await getDoc(msRef);
      msExists = msSnap.exists();
    } catch {
      // Para admin não-master, resource == null em memberships/{id} recusa get; se existir na caixinha, a leitura teria passado.
      msExists = false;
    }
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  if (memberExists) {
    const updatePayload = stripUndefined({
      name: input.name.trim().slice(0, 120),
      email: normEmail,
      phone: (input.phone || '').trim().slice(0, 30),
      role: input.role || existingRole,
      quotas: Math.max(0, Math.min(50, Math.floor(input.quotas))),
      status: 'active' as MemberStatus,
      pix1Type: input.pix1Type,
      pix1Key: input.pix1Key.trim().slice(0, 140),
      pix1Bank: input.pix1Bank.trim().slice(0, 80),
      pix2Type: input.pix2Type,
      pix2Key: input.pix2Key.trim().slice(0, 140),
      pix2Bank: input.pix2Bank.trim().slice(0, 80),
      notes: (input.notes || '').trim().slice(0, 500),
      updatedAt: now,
    });
    batch.update(memberRef, updatePayload);
  } else {
    const memberPayload = stripUndefined({
      name: input.name.trim().slice(0, 120),
      email: normEmail,
      phone: (input.phone || '').trim().slice(0, 30),
      role: input.role,
      quotas: Math.max(0, Math.min(50, Math.floor(input.quotas))),
      status: 'active' as MemberStatus,
      joinedAt: todayISO(),
      hasWonRaffle: false,
      wonRaffleCount: 0,
      pix1Type: input.pix1Type,
      pix1Key: input.pix1Key.trim().slice(0, 140),
      pix1Bank: input.pix1Bank.trim().slice(0, 80),
      pix2Type: input.pix2Type,
      pix2Key: input.pix2Key.trim().slice(0, 140),
      pix2Bank: input.pix2Bank.trim().slice(0, 80),
      notes: (input.notes || '').trim().slice(0, 500),
      createdAt: now,
      updatedAt: now,
    });
    batch.set(memberRef, memberPayload);
  }

  if (normEmail && msRef) {
    if (msExists) {
      batch.update(msRef, {
        caixinhaName: caixinha.name,
        caixinhaYear: caixinha.year,
        role: input.role || existingRole,
        status: 'active',
        updatedAt: now,
      });
    } else {
      batch.set(msRef, {
        email: normEmail,
        caixinhaId: caixinha.id,
        caixinhaName: caixinha.name,
        caixinhaYear: caixinha.year,
        memberId,
        role: input.role,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (input.role === 'admin' && !caixinha.adminEmails.includes(normEmail) && caixinha.adminEmails.length < 10) {
      batch.update(doc(db, 'caixinhas', caixinha.id), {
        adminEmails: [...caixinha.adminEmails, normEmail],
        updatedAt: now,
      });
    }
  }

  let createdMember: Member;
  try {
    await batch.commit();
    const freshSnap = await getDoc(memberRef);
    createdMember = { id: freshSnap.id, ...(freshSnap.data() as Omit<Member, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/members/${memberId}`);
  }

  if (input.generateSchedule && createdMember.quotas > 0) {
    await generateScheduleForMember(caixinha, createdMember);
  }
  return createdMember;
}

export async function updateMemberInCaixinha(
  caixinha: Caixinha,
  member: Member,
  updates: Partial<{
    name: string;
    email: string;
    phone: string;
    role: MemberRole;
    quotas: number;
    status: MemberStatus;
    withdrawnAt: string;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
    notes: string;
  }>,
  isMasterUser: boolean
): Promise<void> {
  const path = `caixinhas/${caixinha.id}/members/${member.id}`;
  try {
    const cleanUpdates = stripUndefined({
      ...updates,
      email: updates.email !== undefined ? normalizeEmail(updates.email) : undefined,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'caixinhas', caixinha.id, 'members', member.id), cleanUpdates);

    const newEmail = updates.email !== undefined ? normalizeEmail(updates.email) : member.email;
    const newRole = updates.role ?? member.role;
    const newStatus = updates.status ?? member.status;

    if (newEmail) {
      const msId = getMembershipDocId(caixinha.id, member.id);
      await setDoc(doc(db, 'memberships', msId), {
        email: newEmail,
        caixinhaId: caixinha.id,
        caixinhaName: caixinha.name,
        caixinhaYear: caixinha.year,
        memberId: member.id,
        role: newRole,
        status: newStatus,
        createdAt: member.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (isMasterUser && updates.role !== undefined) {
      let nextAdminEmails = [...caixinha.adminEmails];
      if (newRole === 'admin' && newEmail && !nextAdminEmails.includes(newEmail) && nextAdminEmails.length < 10) {
        nextAdminEmails.push(newEmail);
      } else if (newRole === 'member' && newEmail && newEmail !== MASTER_EMAIL) {
        nextAdminEmails = nextAdminEmails.filter((e) => e !== newEmail);
      }
      await updateDoc(doc(db, 'caixinhas', caixinha.id), {
        adminEmails: nextAdminEmails,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnMemberPix(
  caixinhaId: string,
  memberId: string,
  updates: {
    phone: string;
    pix1Type: PixKeyType;
    pix1Key: string;
    pix1Bank: string;
    pix2Type: PixKeyType;
    pix2Key: string;
    pix2Bank: string;
  }
): Promise<void> {
  const path = `caixinhas/${caixinhaId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'caixinhas', caixinhaId, 'members', memberId), {
      linkedUid: auth.currentUser?.uid || '',
      phone: updates.phone.trim().slice(0, 30),
      pix1Type: updates.pix1Type,
      pix1Key: updates.pix1Key.trim().slice(0, 140),
      pix1Bank: updates.pix1Bank.trim().slice(0, 80),
      pix2Type: updates.pix2Type,
      pix2Key: updates.pix2Key.trim().slice(0, 140),
      pix2Bank: updates.pix2Bank.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemberDoc(caixinha: Caixinha, member: Member): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'caixinhas', caixinha.id, 'members', member.id));
    if (member.email) {
      batch.delete(doc(db, 'memberships', getMembershipDocId(caixinha.id, member.id)));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `caixinhas/${caixinha.id}/members/${member.id}`);
  }
}

export async function markLedgerEntryPaid(
  caixinhaId: string,
  entry: LedgerEntry,
  paidAmount: number,
  paidDate: string,
  notes?: string
): Promise<void> {
  const path = `caixinhas/${caixinhaId}/ledger/${entry.id}`;
  try {
    const nextStatus = paidAmount >= entry.expectedAmount - 0.01 ? 'paid' : 'pending';
    await updateDoc(
      doc(db, 'caixinhas', caixinhaId, 'ledger', entry.id),
      stripUndefined({
        paidAmount,
        paidDate,
        status: nextStatus,
        notes: notes !== undefined ? notes.slice(0, 500) : entry.notes,
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      })
    );
    if (entry.type === 'loan_interest' && entry.loanId && paidAmount > entry.paidAmount) {
      const delta = paidAmount - entry.paidAmount;
      await updateDoc(doc(db, 'caixinhas', caixinhaId, 'loans', entry.loanId), {
        totalInterestPaid: increment(delta),
        updatedAt: serverTimestamp(),
      });
    } else if (entry.type === 'loan_principal' && entry.loanId && paidAmount > entry.paidAmount) {
      const delta = paidAmount - entry.paidAmount;
      const loanSnap = await getDoc(doc(db, 'caixinhas', caixinhaId, 'loans', entry.loanId));
      if (loanSnap.exists()) {
        await settleLoan(
          caixinhaId,
          { id: loanSnap.id, ...(loanSnap.data() as Omit<Loan, 'id'>) },
          delta
        );
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function waiveLedgerEntry(
  caixinhaId: string,
  entry: LedgerEntry,
  reason: string,
  waivedByUid: string,
  waivedByName: string
): Promise<void> {
  const path = `caixinhas/${caixinhaId}/ledger/${entry.id}`;
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Informe uma justificativa com pelo menos 3 caracteres.');
  }
  const waivedAmount = Number(Math.max(0, entry.expectedAmount - entry.paidAmount).toFixed(2));
  if (waivedAmount <= 0) {
    throw new Error('Este lançamento não possui saldo em aberto para perdoar.');
  }
  try {
    await updateDoc(
      doc(db, 'caixinhas', caixinhaId, 'ledger', entry.id),
      stripUndefined({
        status: 'waived',
        waivedAmount,
        waivedReason: cleanReason,
        waivedByUid,
        waivedByName: (waivedByName || 'Administrador').trim().slice(0, 120),
        waivedAt: new Date().toISOString(),
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      })
    );
    if (entry.type === 'loan_principal' && entry.loanId) {
      const loanRef = doc(db, 'caixinhas', caixinhaId, 'loans', entry.loanId);
      const loanSnap = await getDoc(loanRef);
      if (loanSnap.exists()) {
        const currentRemaining = Number(loanSnap.data().remainingPrincipal) || 0;
        const nextRemaining = Math.max(0, Number((currentRemaining - waivedAmount).toFixed(2)));
        await updateDoc(loanRef, {
          remainingPrincipal: nextRemaining,
          status: nextRemaining <= 0.01 ? 'settled' : 'active',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function revertWaivedLedgerEntry(
  caixinhaId: string,
  entry: LedgerEntry
): Promise<void> {
  const path = `caixinhas/${caixinhaId}/ledger/${entry.id}`;
  const previousWaived = Number(entry.waivedAmount) || 0;
  try {
    const nextStatus = entry.paidAmount >= entry.expectedAmount - 0.01 ? 'paid' : 'pending';
    await updateDoc(doc(db, 'caixinhas', caixinhaId, 'ledger', entry.id), {
      status: nextStatus,
      waivedAmount: 0,
      waivedReason: '',
      waivedByUid: '',
      waivedByName: '',
      waivedAt: '',
      updatedAt: serverTimestamp(),
    });
    if (entry.type === 'loan_principal' && entry.loanId && previousWaived > 0) {
      const loanRef = doc(db, 'caixinhas', caixinhaId, 'loans', entry.loanId);
      const loanSnap = await getDoc(loanRef);
      if (loanSnap.exists()) {
        const data = loanSnap.data();
        const maxPrincipal = Number(data.principalAmount) || 0;
        const currentRemaining = Number(data.remainingPrincipal) || 0;
        const restored = Math.min(
          maxPrincipal,
          Number((currentRemaining + previousWaived).toFixed(2))
        );
        await updateDoc(loanRef, {
          remainingPrincipal: restored,
          status: restored <= 0.01 ? 'settled' : 'active',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addCustomLedgerEntry(
  caixinhaId: string,
  input: {
    memberId: string;
    memberName: string;
    memberEmail: string;
    type: LedgerEntry['type'];
    referenceMonth: number;
    referenceYear: number;
    label: string;
    dueDate: string;
    expectedAmount: number;
    paidAmount?: number;
    paidDate?: string;
    notes?: string;
    loanId?: string;
    raffleId?: string;
  }
): Promise<string> {
  const id = generateSafeId('ldg');
  const paid = input.paidAmount ?? 0;
  const status = paid >= input.expectedAmount - 0.01 && input.expectedAmount > 0 ? 'paid' : 'pending';
  try {
    if (input.type === 'loan_principal' && input.loanId) {
      const loanSnap = await getDoc(doc(db, 'caixinhas', caixinhaId, 'loans', input.loanId));
      if (!loanSnap.exists()) {
        throw new Error('Empréstimo vinculado não encontrado.');
      }
      const loanData = loanSnap.data() as Omit<Loan, 'id'>;
      const maxBalance = Number(loanData.remainingPrincipal) || 0;
      if (loanData.status !== 'active' || maxBalance <= 0.01) {
        throw new Error('Este empréstimo já está quitado.');
      }
      if (input.expectedAmount > maxBalance + 0.01) {
        throw new Error(
          `O valor informado (R$ ${input.expectedAmount.toFixed(2)}) ultrapassa o saldo devedor atual (R$ ${maxBalance.toFixed(2)}).`
        );
      }
    }

    await setDoc(
      doc(db, 'caixinhas', caixinhaId, 'ledger', id),
      stripUndefined({
        memberId: input.memberId,
        memberName: input.memberName,
        memberEmail: normalizeEmail(input.memberEmail),
        type: input.type,
        referenceMonth: input.referenceMonth,
        referenceYear: input.referenceYear,
        quotaIndex: 0,
        label: input.label.trim().slice(0, 140),
        dueDate: input.dueDate,
        expectedAmount: Number(input.expectedAmount.toFixed(2)),
        paidAmount: Number(paid.toFixed(2)),
        paidDate: input.paidDate || '',
        status,
        loanId: input.loanId || '',
        raffleId: input.raffleId || '',
        notes: (input.notes || '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    if (input.type === 'loan_principal' && input.loanId && paid > 0) {
      const loanSnap = await getDoc(doc(db, 'caixinhas', caixinhaId, 'loans', input.loanId));
      if (loanSnap.exists()) {
        await settleLoan(
          caixinhaId,
          { id: loanSnap.id, ...(loanSnap.data() as Omit<Loan, 'id'>) },
          paid
        );
      }
    } else if (input.type === 'loan_interest' && input.loanId && paid > 0) {
      await updateDoc(doc(db, 'caixinhas', caixinhaId, 'loans', input.loanId), {
        totalInterestPaid: increment(paid),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    if (err instanceof Error && !('code' in err)) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `caixinhas/${caixinhaId}/ledger/${id}`);
  }
}

export async function submitPaymentReceipt(
  caixinhaId: string,
  entry: LedgerEntry,
  input: {
    amount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    imageDataUrl: string;
    fileName: string;
    notes?: string;
  }
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login para enviar comprovante.');
  const receiptId = generateSafeId('rec');
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'caixinhas', caixinhaId, 'receipts', receiptId), {
    memberId: entry.memberId,
    memberName: entry.memberName,
    memberEmail: normalizeEmail(entry.memberEmail),
    uploadedByUid: uid,
    ledgerEntryId: entry.id,
    ledgerLabel: entry.label,
    amount: Number(input.amount.toFixed(2)),
    paymentDate: input.paymentDate,
    paymentMethod: input.paymentMethod,
    imageDataUrl: input.imageDataUrl,
    fileName: input.fileName.slice(0, 120),
    status: 'pending',
    notes: (input.notes || '').trim().slice(0, 400),
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'caixinhas', caixinhaId, 'ledger', entry.id), {
    status: 'in_review',
    receiptId,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return receiptId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinhaId}/receipts/${receiptId}`);
  }
}

export async function fetchReceipts(
  caixinhaId: string,
  email: string,
  isAdminView: boolean
): Promise<Array<import('../types').Receipt>> {
  const norm = normalizeEmail(email);
  try {
    const q = isAdminView
      ? query(collection(db, 'caixinhas', caixinhaId, 'receipts'), limit(150))
      : query(
          collection(db, 'caixinhas', caixinhaId, 'receipts'),
          where('memberEmail', '==', norm),
          limit(60)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<import('../types').Receipt, 'id'>) }))
      .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `caixinhas/${caixinhaId}/receipts`);
  }
}

export async function reviewReceipt(
  caixinhaId: string,
  receipt: import('../types').Receipt,
  decision: 'approved' | 'rejected',
  rejectionReason = ''
): Promise<void> {
  const uid = auth.currentUser?.uid || '';
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'caixinhas', caixinhaId, 'receipts', receipt.id), {
    status: decision,
    reviewedByUid: uid,
    reviewedAt: new Date().toISOString(),
    rejectionReason: decision === 'rejected' ? rejectionReason.trim().slice(0, 300) : '',
    updatedAt: now,
  });

  const ledgerRef = doc(db, 'caixinhas', caixinhaId, 'ledger', receipt.ledgerEntryId);
  let linkedEntry: Omit<LedgerEntry, 'id'> | null = null;
  if (decision === 'approved') {
    const ledgerSnap = await getDoc(ledgerRef);
    if (ledgerSnap.exists()) {
      linkedEntry = ledgerSnap.data() as Omit<LedgerEntry, 'id'>;
    }
    batch.update(ledgerRef, {
      status: 'paid',
      paidAmount: receipt.amount,
      paidDate: receipt.paymentDate,
      rejectionReason: '',
      updatedAt: now,
    });
  } else {
    batch.update(ledgerRef, {
      status: 'rejected',
      rejectionReason: rejectionReason.trim().slice(0, 300),
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    if (decision === 'approved' && linkedEntry && linkedEntry.loanId) {
      const prevPaid = linkedEntry.paidAmount || 0;
      const delta = receipt.amount - prevPaid;
      if (delta > 0) {
        if (linkedEntry.type === 'loan_interest') {
          await updateDoc(doc(db, 'caixinhas', caixinhaId, 'loans', linkedEntry.loanId), {
            totalInterestPaid: increment(delta),
            updatedAt: serverTimestamp(),
          });
        } else if (linkedEntry.type === 'loan_principal') {
          const loanSnap = await getDoc(
            doc(db, 'caixinhas', caixinhaId, 'loans', linkedEntry.loanId)
          );
          if (loanSnap.exists()) {
            await settleLoan(
              caixinhaId,
              { id: loanSnap.id, ...(loanSnap.data() as Omit<Loan, 'id'>) },
              delta
            );
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinhaId}/receipts/${receipt.id}`);
  }
}

export async function createLoan(
  caixinha: Caixinha,
  member: Member,
  input: {
    borrowerType: 'member' | 'third_party';
    thirdPartyName?: string;
    thirdPartyPhone?: string;
    principalAmount: number;
    loanDate: string;
    source?: Loan['source'];
    notes?: string;
  }
): Promise<string> {
  const loanId = generateSafeId('loan');
  const calc = calculateFirstInterestDueDate(input.loanDate, caixinha.rules);
  const interestAmount = Number(((input.principalAmount * caixinha.rules.loanInterestRate) / 100).toFixed(2));
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'caixinhas', caixinha.id, 'loans', loanId), {
    memberId: member.id,
    memberName: member.name,
    memberEmail: normalizeEmail(member.email),
    borrowerType: input.borrowerType,
    thirdPartyName: input.borrowerType === 'third_party' ? (input.thirdPartyName || '').trim().slice(0, 120) : '',
    thirdPartyPhone: input.borrowerType === 'third_party' ? (input.thirdPartyPhone || '').trim().slice(0, 30) : '',
    principalAmount: Number(input.principalAmount.toFixed(2)),
    remainingPrincipal: Number(input.principalAmount.toFixed(2)),
    interestRate: caixinha.rules.loanInterestRate,
    loanDate: input.loanDate,
    firstInterestDueDate: calc.dueDate,
    cutoffApplied: calc.cutoffApplied,
    totalInterestPaid: 0,
    status: 'active',
    source: input.source || 'direct',
    notes: (input.notes || '').trim().slice(0, 500),
    createdAt: now,
    updatedAt: now,
  });

  // Gera todos os lançamentos mensais de juros até a data limite de quitação
  // (respeitando dia de corte e mês de exceção)
  const schedule = calculateLoanInterestSchedule(input.loanDate, caixinha.rules);
  const thirdPartySuffix =
    input.borrowerType === 'third_party' && input.thirdPartyName ? ` (${input.thirdPartyName})` : '';
  for (const item of schedule) {
    const entryId = generateSafeId('lint');
    batch.set(doc(db, 'caixinhas', caixinha.id, 'ledger', entryId), {
      memberId: member.id,
      memberName: member.name,
      memberEmail: normalizeEmail(member.email),
      type: 'loan_interest',
      referenceMonth: item.targetMonth,
      referenceYear: item.targetYear,
      quotaIndex: 0,
      label: `Juros empréstimo ${MONTH_NAMES[item.targetMonth - 1]}/${item.targetYear}${thirdPartySuffix}`.slice(
        0,
        140
      ),
      dueDate: item.dueDate,
      expectedAmount: interestAmount,
      paidAmount: 0,
      status: 'pending',
      loanId,
      notes: `Empréstimo de ${input.principalAmount.toFixed(2)} em ${input.loanDate}`.slice(0, 500),
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    return loanId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/loans/${loanId}`);
  }
}

export async function settleLoan(
  caixinhaId: string,
  loan: Loan,
  amountPaid: number
): Promise<{ removedFutureEntries: number; updatedFutureEntries: number; settled: boolean }> {
  const safeAmount = Number(amountPaid);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }
  if (safeAmount > loan.remainingPrincipal + 0.01) {
    throw new Error(
      `O valor informado (R$ ${safeAmount.toFixed(2)}) ultrapassa o saldo devedor atual (R$ ${loan.remainingPrincipal.toFixed(2)}).`
    );
  }
  const remaining = Math.max(0, Number((loan.remainingPrincipal - safeAmount).toFixed(2)));
  const settled = remaining <= 0.01;
  const today = todayISO();
  let removedFutureEntries = 0;
  let updatedFutureEntries = 0;

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    batch.update(doc(db, 'caixinhas', caixinhaId, 'loans', loan.id), {
      remainingPrincipal: remaining,
      status: settled ? 'settled' : 'active',
      updatedAt: now,
    });

    const ledgerSnap = await getDocs(
      query(
        collection(db, 'caixinhas', caixinhaId, 'ledger'),
        where('loanId', '==', loan.id),
        limit(120)
      )
    );

    const nextInterestAmount = Number(((remaining * loan.interestRate) / 100).toFixed(2));
    for (const d of ledgerSnap.docs) {
      const entry = d.data() as Omit<LedgerEntry, 'id'>;
      if (entry.type !== 'loan_interest') continue;
      const isFutureUnpaid =
        (entry.status === 'pending' || entry.status === 'rejected') &&
        (entry.paidAmount || 0) <= 0.01 &&
        entry.dueDate > today;
      if (!isFutureUnpaid) continue;

      if (settled) {
        batch.delete(d.ref);
        removedFutureEntries += 1;
      } else if (Math.abs(entry.expectedAmount - nextInterestAmount) > 0.009) {
        batch.update(d.ref, {
          expectedAmount: nextInterestAmount,
          notes: `Recalculado após amortização (saldo devedor: R$ ${remaining.toFixed(2)})`.slice(0, 500),
          updatedAt: now,
        });
        updatedFutureEntries += 1;
      }
    }

    await batch.commit();
    return { removedFutureEntries, updatedFutureEntries, settled };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinhaId}/loans/${loan.id}`);
  }
}

export async function submitLoanAmortization(
  caixinha: Caixinha,
  loan: Loan,
  input: {
    amount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    imageDataUrl?: string;
    fileName?: string;
    notes?: string;
    approveImmediately?: boolean;
  }
): Promise<{
  settled: boolean;
  approved: boolean;
  removedFutureEntries: number;
  updatedFutureEntries: number;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login para registrar a amortização.');

  const safeAmount = Number(input.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }
  if (safeAmount > loan.remainingPrincipal + 0.01) {
    throw new Error(
      `O valor informado (R$ ${safeAmount.toFixed(2)}) ultrapassa o saldo devedor atual (R$ ${loan.remainingPrincipal.toFixed(2)}).`
    );
  }

  const approveImmediately = Boolean(input.approveImmediately);
  const hasReceipt = Boolean(input.imageDataUrl);
  if (!approveImmediately && !hasReceipt) {
    throw new Error('Anexe o comprovante de pagamento (JPG, PNG ou PDF) para enviar para conferência.');
  }

  const isFullPayoff = Math.abs(safeAmount - loan.remainingPrincipal) <= 0.01;
  const [yStr, mStr] = (input.paymentDate || todayISO()).split('-');
  const refYear = Number(yStr) || caixinha.year;
  const refMonth = Math.min(12, Math.max(1, Number(mStr) || 1));
  const thirdPartySuffix =
    loan.borrowerType === 'third_party' && loan.thirdPartyName
      ? ` (${loan.thirdPartyName})`
      : '';
  const actionLabel = isFullPayoff ? 'Quitação empréstimo' : 'Amortização empréstimo';
  const label = `${actionLabel} ${MONTH_NAMES[refMonth - 1]}/${refYear}${thirdPartySuffix}`.slice(
    0,
    140
  );

  const entryId = generateSafeId('lpr');
  const receiptId = hasReceipt ? generateSafeId('rec') : '';
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const normEmail = normalizeEmail(loan.memberEmail);
  const cleanNotes = (input.notes || '').trim().slice(0, 400);

  batch.set(
    doc(db, 'caixinhas', caixinha.id, 'ledger', entryId),
    stripUndefined({
      memberId: loan.memberId,
      memberName: loan.memberName,
      memberEmail: normEmail,
      type: 'loan_principal',
      referenceMonth: refMonth,
      referenceYear: refYear,
      quotaIndex: 0,
      label,
      dueDate: input.paymentDate,
      expectedAmount: Number(safeAmount.toFixed(2)),
      paidAmount: approveImmediately ? Number(safeAmount.toFixed(2)) : 0,
      paidDate: approveImmediately ? input.paymentDate : '',
      status: approveImmediately ? 'paid' : 'in_review',
      receiptId: hasReceipt ? receiptId : undefined,
      loanId: loan.id,
      notes: (
        cleanNotes ||
        `${isFullPayoff ? 'Quitação total' : 'Amortização parcial'} do empréstimo de ${loan.loanDate}`
      ).slice(0, 500),
      createdAt: now,
      updatedAt: now,
    })
  );

  if (hasReceipt && input.imageDataUrl) {
    batch.set(
      doc(db, 'caixinhas', caixinha.id, 'receipts', receiptId),
      stripUndefined({
        memberId: loan.memberId,
        memberName: loan.memberName,
        memberEmail: normEmail,
        uploadedByUid: uid,
        ledgerEntryId: entryId,
        ledgerLabel: label,
        amount: Number(safeAmount.toFixed(2)),
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        imageDataUrl: input.imageDataUrl,
        fileName: (input.fileName || 'comprovante.jpg').slice(0, 120),
        status: approveImmediately ? 'approved' : 'pending',
        reviewedByUid: approveImmediately ? uid : undefined,
        reviewedAt: approveImmediately ? new Date().toISOString() : undefined,
        notes: cleanNotes,
        createdAt: now,
        updatedAt: now,
      })
    );
  }

  try {
    await batch.commit();
    if (approveImmediately) {
      const res = await settleLoan(caixinha.id, loan, safeAmount);
      return {
        settled: res.settled,
        approved: true,
        removedFutureEntries: res.removedFutureEntries,
        updatedFutureEntries: res.updatedFutureEntries,
      };
    }
    return {
      settled: false,
      approved: false,
      removedFutureEntries: 0,
      updatedFutureEntries: 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/ledger/${entryId}`);
  }
}

export async function syncActiveLoansInterestEntries(
  caixinha: Caixinha,
  loans: Loan[],
  ledger: LedgerEntry[]
): Promise<number> {
  const activeLoans = loans.filter((l) => l.status === 'active' && l.remainingPrincipal > 0.01);
  if (activeLoans.length === 0) return 0;

  const existingByLoan = new Map<string, Set<string>>();
  for (const e of ledger) {
    if (e.type !== 'loan_interest' || !e.loanId) continue;
    const set = existingByLoan.get(e.loanId) || new Set<string>();
    set.add(`${e.referenceYear}-${e.referenceMonth}`);
    existingByLoan.set(e.loanId, set);
  }

  let batch = writeBatch(db);
  let ops = 0;
  let created = 0;
  const now = serverTimestamp();

  const flush = async () => {
    if (ops === 0) return;
    await batch.commit();
    batch = writeBatch(db);
    ops = 0;
  };

  try {
    for (const loan of activeLoans) {
      const rate = Number.isFinite(loan.interestRate)
        ? loan.interestRate
        : caixinha.rules.loanInterestRate;
      const interestAmount = Number(((loan.remainingPrincipal * rate) / 100).toFixed(2));
      if (interestAmount <= 0) continue;

      const schedule = calculateLoanInterestSchedule(loan.loanDate, caixinha.rules);
      const existing = existingByLoan.get(loan.id) || new Set<string>();
      const thirdPartySuffix =
        loan.borrowerType === 'third_party' && loan.thirdPartyName
          ? ` (${loan.thirdPartyName})`
          : '';

      for (const item of schedule) {
        const key = `${item.targetYear}-${item.targetMonth}`;
        if (existing.has(key)) continue;

        const entryId = generateSafeId('lint');
        batch.set(doc(db, 'caixinhas', caixinha.id, 'ledger', entryId), {
          memberId: loan.memberId,
          memberName: loan.memberName,
          memberEmail: normalizeEmail(loan.memberEmail),
          type: 'loan_interest',
          referenceMonth: item.targetMonth,
          referenceYear: item.targetYear,
          quotaIndex: 0,
          label: `Juros empréstimo ${MONTH_NAMES[item.targetMonth - 1]}/${item.targetYear}${thirdPartySuffix}`.slice(
            0,
            140
          ),
          dueDate: item.dueDate,
          expectedAmount: interestAmount,
          paidAmount: 0,
          status: 'pending',
          loanId: loan.id,
          notes: `Gerado sobre saldo devedor de ${loan.remainingPrincipal.toFixed(2)} (empréstimo em ${loan.loanDate})`.slice(
            0,
            500
          ),
          createdAt: now,
          updatedAt: now,
        });
        existing.add(key);
        ops += 1;
        created += 1;
        if (ops >= 400) {
          await flush();
        }
      }
    }
    await flush();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/ledger`);
  }
}

export async function createLoanSchedule(
  caixinha: Caixinha,
  member: Member,
  input: {
    borrowerType?: 'member' | 'third_party';
    thirdPartyName?: string;
    thirdPartyPhone?: string;
    amount: number;
    targetDate: string;
    notes?: string;
  }
): Promise<string> {
  const id = generateSafeId('sch');
  const [yStr, mStr] = (input.targetDate || todayISO()).split('-');
  const targetYear = Math.min(2100, Math.max(2020, Number(yStr) || caixinha.year));
  const targetMonth = Math.min(12, Math.max(1, Number(mStr) || 1));
  const estimatedInterest = Number(((input.amount * caixinha.rules.loanInterestRate) / 100).toFixed(2));
  const penaltyAmount = Number(((estimatedInterest * caixinha.rules.scheduleCancelPenaltyRate) / 100).toFixed(2));
  const borrowerType =
    caixinha.rules.allowThirdPartyLoans && input.borrowerType === 'third_party'
      ? 'third_party'
      : 'member';
  try {
    await setDoc(doc(db, 'caixinhas', caixinha.id, 'schedules', id), {
      memberId: member.id,
      memberName: member.name,
      memberEmail: normalizeEmail(member.email),
      borrowerType,
      thirdPartyName:
        borrowerType === 'third_party' ? (input.thirdPartyName || '').trim().slice(0, 120) : '',
      thirdPartyPhone:
        borrowerType === 'third_party' ? (input.thirdPartyPhone || '').trim().slice(0, 30) : '',
      amount: Number(input.amount.toFixed(2)),
      targetDate: input.targetDate,
      targetMonth,
      targetYear,
      estimatedInterest,
      penaltyAmount,
      status: 'scheduled',
      notes: (input.notes || '').trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `caixinhas/${caixinha.id}/schedules/${id}`);
  }
}

export async function requestScheduleWithdrawal(
  caixinhaId: string,
  scheduleId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'caixinhas', caixinhaId, 'schedules', scheduleId), {
      status: 'cancel_requested',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinhaId}/schedules/${scheduleId}`);
  }
}

export async function rescheduleLoanSchedule(
  caixinhaId: string,
  scheduleId: string,
  newTargetDate: string
): Promise<void> {
  const [yStr, mStr] = newTargetDate.split('-');
  const targetYear = Math.min(2100, Math.max(2020, Number(yStr) || new Date().getFullYear()));
  const targetMonth = Math.min(12, Math.max(1, Number(mStr) || 1));
  try {
    await updateDoc(doc(db, 'caixinhas', caixinhaId, 'schedules', scheduleId), {
      targetDate: newTargetDate,
      targetMonth,
      targetYear,
      status: 'scheduled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinhaId}/schedules/${scheduleId}`);
  }
}

export async function cancelExpiredScheduleWithoutPenalty(
  caixinhaId: string,
  scheduleId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'caixinhas', caixinhaId, 'schedules', scheduleId), {
      status: 'cancelled_by_admin',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinhaId}/schedules/${scheduleId}`);
  }
}

export async function cancelLoanSchedule(
  caixinha: Caixinha,
  schedule: LoanSchedule,
  member: Member,
  convertToLoan: boolean
): Promise<void> {
  const schDate =
    schedule.targetDate ||
    buildIsoDate(schedule.targetYear, schedule.targetMonth, caixinha.rules.dueDay);
  const labelRef = schedule.targetDate
    ? schDate.split('-').reverse().join('/')
    : `${MONTH_NAMES[schedule.targetMonth - 1]}/${schedule.targetYear}`;
  try {
    const status = convertToLoan ? 'cancelled_converted_penalty' : 'cancelled_paid_penalty';
    await updateDoc(doc(db, 'caixinhas', caixinha.id, 'schedules', schedule.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (convertToLoan) {
      await createLoan(caixinha, member, {
        borrowerType: 'member',
        principalAmount: schedule.penaltyAmount,
        loanDate: todayISO(),
        source: 'from_penalty',
        notes: `Multa por desistência do agendamento (${labelRef}) convertida em empréstimo.`,
      });
    } else {
      await addCustomLedgerEntry(caixinha.id, {
        memberId: member.id,
        memberName: member.name,
        memberEmail: member.email,
        type: 'schedule_penalty',
        referenceMonth: schedule.targetMonth,
        referenceYear: schedule.targetYear,
        label: `Multa desistência agendamento ${labelRef}`.slice(0, 140),
        dueDate: schDate,
        expectedAmount: schedule.penaltyAmount,
        paidAmount: 0,
        notes: 'Cláusula 6ª: multa por desistência de agendamento.',
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinha.id}/schedules/${schedule.id}`);
  }
}

export async function convertScheduleToLoan(
  caixinha: Caixinha,
  schedule: LoanSchedule,
  member: Member,
  loanDate?: string
): Promise<void> {
  const effectiveLoanDate = loanDate || schedule.targetDate || todayISO();
  const labelRef = schedule.targetDate
    ? schedule.targetDate.split('-').reverse().join('/')
    : `${schedule.targetMonth}/${schedule.targetYear}`;
  const borrowerType =
    caixinha.rules.allowThirdPartyLoans && schedule.borrowerType === 'third_party'
      ? 'third_party'
      : 'member';
  try {
    await updateDoc(doc(db, 'caixinhas', caixinha.id, 'schedules', schedule.id), {
      status: 'converted_to_loan',
      updatedAt: serverTimestamp(),
    });
    await createLoan(caixinha, member, {
      borrowerType,
      thirdPartyName: borrowerType === 'third_party' ? schedule.thirdPartyName || '' : '',
      thirdPartyPhone: borrowerType === 'third_party' ? schedule.thirdPartyPhone || '' : '',
      principalAmount: schedule.amount,
      loanDate: effectiveLoanDate,
      source: 'from_schedule',
      notes: `Convertido do agendamento (${labelRef}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `caixinhas/${caixinha.id}/schedules/${schedule.id}`);
  }
}

export async function createRaffle(
  caixinha: Caixinha,
  input: {
    title: string;
    kind: Raffle['kind'];
    month: number;
    year: number;
    ticketAmount: number;
    totalCollected: number;
    prizeMode: Raffle['prizeMode'];
    prizeConfigValue: number;
    objectDescription?: string;
    generateChargesForActive?: boolean;
  },
  activeMembers: Member[]
): Promise<string> {
  const id = generateSafeId('raf');
  const totalPrizePool =
    input.prizeMode === 'object'
      ? 0
      : input.prizeMode === 'percent'
        ? Number(((input.totalCollected * input.prizeConfigValue) / 100).toFixed(2))
        : Number(input.prizeConfigValue.toFixed(2));
  const netToGeneralPool = Math.max(0, Number((input.totalCollected - totalPrizePool).toFixed(2)));
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'caixinhas', caixinha.id, 'raffles', id), {
    title: input.title.trim().slice(0, 120),
    kind: input.kind,
    month: input.month,
    year: input.year,
    ticketAmount: Number(input.ticketAmount.toFixed(2)),
    totalCollected: Number(input.totalCollected.toFixed(2)),
    prizeMode: input.prizeMode,
    prizeConfigValue: Number(input.prizeConfigValue.toFixed(2)),
    totalPrizePool,
    netToGeneralPool,
    objectDescription: (input.objectDescription || '').trim().slice(0, 200),
    winners: [],
    status: 'open',
    createdAt: now,
    updatedAt: now,
  });

  if (input.generateChargesForActive && input.ticketAmount > 0) {
    for (const m of activeMembers) {
      if (m.quotas <= 0) continue;
      const entryId = generateSafeId('rfchg');
      batch.set(doc(db, 'caixinhas', caixinha.id, 'ledger', entryId), {
        memberId: m.id,
        memberName: m.name,
        memberEmail: normalizeEmail(m.email),
        type: 'raffle',
        referenceMonth: input.month,
        referenceYear: input.year,
        quotaIndex: 0,
        label: `${input.title} (${m.quotas} ${m.quotas === 1 ? 'cota' : 'cotas'})`,
        dueDate: buildIsoDate(input.year, input.month, caixinha.rules.dueDay),
        expectedAmount: Number((input.ticketAmount * m.quotas).toFixed(2)),
        paidAmount: 0,
        status: 'pending',
        raffleId: id,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinha.id}/raffles/${id}`);
  }
}

export async function addRaffleWinner(
  caixinhaId: string,
  raffle: Raffle,
  winner: RaffleWinner
): Promise<void> {
  const nextWinners = [...raffle.winners, winner];
  const totalPrizes = nextWinners.reduce((s, w) => s + w.prizeAmount, 0);
  const effectivePrizePool = Math.max(raffle.totalPrizePool, totalPrizes);
  const netToGeneralPool = Math.max(0, Number((raffle.totalCollected - effectivePrizePool).toFixed(2)));
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'caixinhas', caixinhaId, 'raffles', raffle.id), {
    winners: nextWinners,
    totalPrizePool: Number(effectivePrizePool.toFixed(2)),
    netToGeneralPool,
    status: 'drawn',
    updatedAt: now,
  });

  batch.update(doc(db, 'caixinhas', caixinhaId, 'members', winner.memberId), {
    hasWonRaffle: true,
    wonRaffleCount: increment(1),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `caixinhas/${caixinhaId}/raffles/${raffle.id}`);
  }
}

export async function fetchMyJoinRequests(uid: string): Promise<JoinRequest[]> {
  try {
    const q = query(collection(db, 'joinRequests'), where('uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<JoinRequest, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'joinRequests');
  }
}

export async function fetchJoinRequestsForCaixinha(caixinhaId: string): Promise<JoinRequest[]> {
  try {
    const q = query(
      collection(db, 'joinRequests'),
      where('caixinhaId', '==', caixinhaId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<JoinRequest, 'id'>) }))
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'joinRequests');
  }
}

export async function fetchAllJoinRequestsForMaster(): Promise<JoinRequest[]> {
  try {
    const q = query(collection(db, 'joinRequests'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<JoinRequest, 'id'>) }))
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'joinRequests');
  }
}

export async function createJoinRequest(input: {
  uid: string;
  email: string;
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
}): Promise<string> {
  const id = generateSafeId('jr');
  const normEmail = normalizeEmail(input.email);
  const path = `joinRequests/${id}`;
  const cleanName = input.name.trim().slice(0, 120);
  const cleanPhone = (input.phone || '').trim().slice(0, 30);
  const cleanPix1Key = input.pix1Key.trim().slice(0, 140);
  const cleanPix1Bank = input.pix1Bank.trim().slice(0, 80);
  const cleanPix2Key = input.pix2Key.trim().slice(0, 140);
  const cleanPix2Bank = input.pix2Bank.trim().slice(0, 80);
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(doc(db, 'joinRequests', id), stripUndefined({
      uid: input.uid,
      name: cleanName,
      email: normEmail,
      phone: cleanPhone,
      caixinhaId: input.caixinhaId,
      caixinhaName: input.caixinhaName.trim().slice(0, 120),
      caixinhaYear: input.caixinhaYear,
      requestedQuotas: Math.max(1, Math.min(50, Math.floor(input.requestedQuotas))),
      pix1Type: input.pix1Type,
      pix1Key: cleanPix1Key,
      pix1Bank: cleanPix1Bank,
      pix2Type: input.pix2Type,
      pix2Key: cleanPix2Key,
      pix2Bank: cleanPix2Bank,
      notes: (input.notes || '').trim().slice(0, 500),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    }));
    // Mantém o perfil global do usuário sincronizado com os dados de pré-cadastro
    batch.update(doc(db, 'users', input.uid), stripUndefined({
      displayName: cleanName,
      phone: cleanPhone,
      pix1Type: input.pix1Type,
      pix1Key: cleanPix1Key,
      pix1Bank: cleanPix1Bank,
      pix2Type: input.pix2Type,
      pix2Key: cleanPix2Key,
      pix2Bank: cleanPix2Bank,
      updatedAt: now,
    }));
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateJoinRequestDetails(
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
): Promise<void> {
  const path = `joinRequests/${requestId}`;
  try {
    await updateDoc(
      doc(db, 'joinRequests', requestId),
      stripUndefined({
        name: updates.name.trim().slice(0, 120),
        phone: (updates.phone || '').trim().slice(0, 30),
        requestedQuotas: Math.max(1, Math.min(50, Math.floor(updates.requestedQuotas))),
        pix1Type: updates.pix1Type,
        pix1Key: updates.pix1Key.trim().slice(0, 140),
        pix1Bank: updates.pix1Bank.trim().slice(0, 80),
        pix2Type: updates.pix2Type,
        pix2Key: updates.pix2Key.trim().slice(0, 140),
        pix2Bank: updates.pix2Bank.trim().slice(0, 80),
        notes: (updates.notes || '').trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reassignJoinRequestCaixinha(
  requestId: string,
  target: { id: string; name: string; year: number }
): Promise<void> {
  const path = `joinRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'joinRequests', requestId), {
      caixinhaId: target.id,
      caixinhaName: target.name.trim().slice(0, 120),
      caixinhaYear: target.year,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function approveJoinRequest(
  caixinha: Caixinha,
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
): Promise<Member> {
  const member = await addMemberToCaixinha(caixinha, {
    name: overrides.name,
    email: request.email,
    phone: overrides.phone,
    role: overrides.role,
    quotas: overrides.quotas,
    pix1Type: overrides.pix1Type,
    pix1Key: overrides.pix1Key,
    pix1Bank: overrides.pix1Bank,
    pix2Type: overrides.pix2Type,
    pix2Key: overrides.pix2Key,
    pix2Bank: overrides.pix2Bank,
    notes: overrides.notes,
    generateSchedule: overrides.generateSchedule,
  });

  const path = `joinRequests/${request.id}`;
  try {
    await updateDoc(
      doc(db, 'joinRequests', request.id),
      stripUndefined({
        name: overrides.name.trim().slice(0, 120),
        phone: (overrides.phone || '').trim().slice(0, 30),
        requestedQuotas: Math.max(1, Math.min(50, Math.floor(overrides.quotas))),
        pix1Type: overrides.pix1Type,
        pix1Key: overrides.pix1Key.trim().slice(0, 140),
        pix1Bank: overrides.pix1Bank.trim().slice(0, 80),
        pix2Type: overrides.pix2Type,
        pix2Key: overrides.pix2Key.trim().slice(0, 140),
        pix2Bank: overrides.pix2Bank.trim().slice(0, 80),
        notes: (overrides.notes || '').trim().slice(0, 500),
        status: 'approved',
        reviewedByUid: auth.currentUser?.uid || '',
        reviewedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  return member;
}

export async function rejectJoinRequest(requestId: string, reason: string): Promise<void> {
  const path = `joinRequests/${requestId}`;
  try {
    await updateDoc(
      doc(db, 'joinRequests', requestId),
      stripUndefined({
        status: 'rejected',
        rejectionReason: reason.trim().slice(0, 300),
        reviewedByUid: auth.currentUser?.uid || '',
        reviewedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteJoinRequest(requestId: string): Promise<void> {
  const path = `joinRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'joinRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchMembersForCaixinha(caixinhaId: string): Promise<Member[]> {
  const path = `caixinhas/${caixinhaId}/members`;
  try {
    const snap = await getDocs(query(collection(db, 'caixinhas', caixinhaId, 'members'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function importMembersFromCaixinha(
  targetCaixinha: Caixinha,
  items: Array<{ source: Member; quotas: number }>,
  options: {
    generateSchedule: boolean;
  }
): Promise<{ imported: number; failed: number; lastError: string }> {
  let imported = 0;
  let failed = 0;
  let lastError = '';

  for (const item of items) {
    try {
      await addMemberToCaixinha(targetCaixinha, {
        name: item.source.name,
        email: item.source.email || '',
        phone: item.source.phone || '',
        // Importação entre ciclos sempre entra como participante; promoção para admin continua exclusiva do Master.
        role: 'member',
        quotas: Math.max(0, Math.min(50, Math.floor(item.quotas))),
        pix1Type: item.source.pix1Type || '',
        pix1Key: item.source.pix1Key || '',
        pix1Bank: item.source.pix1Bank || '',
        pix2Type: item.source.pix2Type || '',
        pix2Key: item.source.pix2Key || '',
        pix2Bank: item.source.pix2Bank || '',
        notes: item.source.notes || '',
        generateSchedule: options.generateSchedule,
      });
      imported += 1;
    } catch (err) {
      failed += 1;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return { imported, failed, lastError };
}

const CAIXINHA_SUBCOLLECTIONS = [
  'receipts',
  'ledger',
  'loans',
  'schedules',
  'raffles',
  'members',
] as const;

async function deleteCollectionInBatches(
  colRef: ReturnType<typeof collection>,
  batchSize = 300
): Promise<number> {
  let total = 0;
  while (true) {
    const snap = await getDocs(query(colRef, limit(batchSize)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < batchSize) break;
  }
  return total;
}

async function deleteDocsByFieldInBatches(
  colName: string,
  field: string,
  value: string,
  batchSize = 300
): Promise<number> {
  let total = 0;
  while (true) {
    const snap = await getDocs(query(collection(db, colName), where(field, '==', value), limit(batchSize)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    total += snap.size;
    if (snap.size < batchSize) break;
  }
  return total;
}

export async function deleteCaixinhaDeep(caixinhaId: string): Promise<number> {
  let removed = 0;
  try {
    for (const sub of CAIXINHA_SUBCOLLECTIONS) {
      removed += await deleteCollectionInBatches(collection(db, 'caixinhas', caixinhaId, sub));
    }
    removed += await deleteDocsByFieldInBatches('memberships', 'caixinhaId', caixinhaId);
    await deleteDoc(doc(db, 'caixinhas', caixinhaId));
    removed += 1;
    try {
      await deleteDoc(doc(db, 'caixinhaDirectory', caixinhaId));
      removed += 1;
    } catch {
      // ignore if directory item does not exist
    }
    return removed;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `caixinhas/${caixinhaId}`);
  }
}

export async function executeSystemReset(options: {
  mode: 'full' | 'partial';
  caixinhaIdsToDelete?: string[];
  deleteAllReceipts?: boolean;
  deleteAllJoinRequests?: boolean;
  deleteNonMasterUsers?: boolean;
  allCaixinhas?: Caixinha[];
  masterUid: string;
  onProgress?: (msg: string) => void;
}): Promise<{ removedDocs: number }> {
  let removedDocs = 0;
  const allCxIds = (options.allCaixinhas || []).map((c) => c.id);
  const progress = (msg: string) => options.onProgress?.(msg);

  if (options.mode === 'full') {
    // 1. Apaga todas as caixinhas e suas subcoleções
    for (let i = 0; i < allCxIds.length; i++) {
      const c = options.allCaixinhas![i];
      progress(`Apagando caixinha ${i + 1}/${allCxIds.length}: ${c.name}...`);
      removedDocs += await deleteCaixinhaDeep(c.id);
    }

    // 2. Limpa qualquer registro remanescente em memberships e caixinhaDirectory
    progress('Limpando vínculos e catálogo de caixinhas...');
    try {
      removedDocs += await deleteCollectionInBatches(collection(db, 'memberships'));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'memberships');
    }
    try {
      removedDocs += await deleteCollectionInBatches(collection(db, 'caixinhaDirectory'));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'caixinhaDirectory');
    }

    // 3. Apaga todos os pré-cadastros
    progress('Apagando todos os pré-cadastros...');
    try {
      removedDocs += await deleteCollectionInBatches(collection(db, 'joinRequests'));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'joinRequests');
    }

    // 4. Apaga todos os perfis de usuários exceto o Master
    progress('Apagando perfis de usuários (mantendo o Master)...');
    try {
      const uSnap = await getDocs(query(collection(db, 'users'), limit(500)));
      const toDelete = uSnap.docs.filter((d) => {
        const data = d.data() as Partial<UserProfile>;
        return d.id !== options.masterUid && normalizeEmail(data.email || '') !== MASTER_EMAIL;
      });
      for (let i = 0; i < toDelete.length; i += 300) {
        const batch = writeBatch(db);
        toDelete.slice(i, i + 300).forEach((d) => batch.delete(d.ref));
        await batch.commit();
        removedDocs += Math.min(300, toDelete.length - i);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'users');
    }

    return { removedDocs };
  }

  // Modo parcial
  const targetCxIds = options.caixinhaIdsToDelete || [];
  const targetSet = new Set(targetCxIds);

  if (options.deleteAllReceipts) {
    const remainingIds = allCxIds.filter((id) => !targetSet.has(id));
    for (let i = 0; i < remainingIds.length; i++) {
      const cid = remainingIds[i];
      progress(`Limpando comprovantes (${i + 1}/${remainingIds.length})...`);
      try {
        removedDocs += await deleteCollectionInBatches(collection(db, 'caixinhas', cid, 'receipts'));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `caixinhas/${cid}/receipts`);
      }
    }
  }

  for (let i = 0; i < targetCxIds.length; i++) {
    const cid = targetCxIds[i];
    const cName = options.allCaixinhas?.find((c) => c.id === cid)?.name || cid;
    progress(`Excluindo caixinha ${i + 1}/${targetCxIds.length}: ${cName}...`);
    removedDocs += await deleteCaixinhaDeep(cid);
  }

  if (options.deleteAllJoinRequests) {
    progress('Excluindo pré-cadastros...');
    try {
      removedDocs += await deleteCollectionInBatches(collection(db, 'joinRequests'));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'joinRequests');
    }
  }

  if (options.deleteNonMasterUsers) {
    progress('Excluindo perfis de usuários (mantendo o Master)...');
    try {
      const uSnap = await getDocs(query(collection(db, 'users'), limit(500)));
      const toDelete = uSnap.docs.filter((d) => {
        const data = d.data() as Partial<UserProfile>;
        return d.id !== options.masterUid && normalizeEmail(data.email || '') !== MASTER_EMAIL;
      });
      for (let i = 0; i < toDelete.length; i += 300) {
        const batch = writeBatch(db);
        toDelete.slice(i, i + 300).forEach((d) => batch.delete(d.ref));
        await batch.commit();
        removedDocs += Math.min(300, toDelete.length - i);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'users');
    }
  }

  return { removedDocs };
}

