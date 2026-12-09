import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import { authApi, externalApi, extractApiError, skripsiApi } from '../api/client';
import { getNotificationsForUser } from '../utils/notifications';

const AUTH_USER_KEY = 'sisri_auth_user';
const AUTH_TOKEN_KEY = 'sisri_auth_token';
const ACTIVE_CASE_KEY = 'sisri_active_case_id';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredCaseId() {
  try {
    const raw = localStorage.getItem(ACTIVE_CASE_KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function persistSession(user, token) {
  try {
    if (user) {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_USER_KEY);
    }
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else if (!user) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

function persistActiveCaseId(caseId) {
  try {
    if (caseId !== null && caseId !== undefined) {
      localStorage.setItem(ACTIVE_CASE_KEY, String(caseId));
    } else {
      localStorage.removeItem(ACTIVE_CASE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function casesForUser(caseList, user) {
  if (user?.role !== 'mahasiswa') return caseList;
  if (user?.id != null) {
    return caseList.filter((item) => String(item.mahasiswaId) === String(user.id));
  }
  return caseList;
}

function resolveCaseId(allCases, targetUser, preferredCaseId) {
  const caseList = casesForUser(allCases, targetUser);
  if (caseList.length === 0) {
    return null;
  }
  if (preferredCaseId !== null && preferredCaseId !== undefined) {
    const matchedPreferred = caseList.find(
      (item) => String(item.id) === String(preferredCaseId)
    );
    if (matchedPreferred) {
      return matchedPreferred.id;
    }
  }
  if (targetUser?.role === 'mahasiswa') {
    const studentCase = caseList.find(
      (item) =>
        String(item.mahasiswaId) === String(targetUser.id) ||
        String(item.mahasiswa?.id) === String(targetUser.id)
    );
    if (studentCase) {
      return studentCase.id;
    }
  }
  return caseList[0].id;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredUser());
  const [actors, setActors] = useState([]);
  const [lecturers, setLecturers] = useState([]);
  const [cases, setCases] = useState([]);
  const [activeCaseId, setActiveCaseId] = useState(() => readStoredCaseId());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const activeCaseIdRef = useRef(activeCaseId);
  activeCaseIdRef.current = activeCaseId;

  const userRef = useRef(user);
  userRef.current = user;

  const seenNotifKeyRef = useRef(null);

  const syncCaseId = useCallback((nextId) => {
    setActiveCaseId(nextId);
    persistActiveCaseId(nextId);
  }, []);

  const refreshCases = useCallback(
    async (preserveCaseId = true) => {
      setLoading(true);
      setError(null);
      try {
        const res = await skripsiApi.list();
        const nextCases = res.cases || [];
        setCases(nextCases);

        const preferredId =
          typeof preserveCaseId === 'number' || typeof preserveCaseId === 'string'
            ? preserveCaseId
            : preserveCaseId === true
              ? activeCaseIdRef.current
              : null;

        const nextCaseId = resolveCaseId(nextCases, userRef.current, preferredId);
        syncCaseId(nextCaseId);
        return nextCases;
      } catch (err) {
        const message = extractApiError(err, 'Gagal memuat daftar kasus skripsi.');
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [syncCaseId]
  );

  // Silent background refresh so notifications stay live across tabs/actors
  useEffect(() => {
    if (!user?.id || import.meta.env?.MODE === 'test') return undefined;

    const timer = window.setInterval(async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await skripsiApi.list();
        const nextCases = res.cases || [];
        setCases(nextCases);
      } catch {
        // Ignore background polling errors
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setLoading(true);
      setError(null);
      try {
        const actorRes = await authApi.getActors();
        if (!cancelled) {
          setActors(actorRes.actors || []);
          setLecturers(actorRes.lecturers || []);
        }

        if (userRef.current) {
          const caseRes = await skripsiApi.list();
          if (!cancelled) {
            const nextCases = caseRes.cases || [];
            setCases(nextCases);
            const nextCaseId = resolveCaseId(
              nextCases,
              userRef.current,
              activeCaseIdRef.current
            );
            syncCaseId(nextCaseId);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, 'Gagal menghubungkan ke server SISRI.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [syncCaseId]);

  const login = useCallback(
    async (username, password, role) => {
      setLoading(true);
      setError(null);
      try {
        const res = await authApi.login(username, password, role);
        persistSession(res.user, res.token);
        setUser(res.user);
        userRef.current = res.user;

        const caseRes = await skripsiApi.list();
        const nextCases = caseRes.cases || [];
        setCases(nextCases);

        const nextCaseId = resolveCaseId(
          nextCases,
          res.user,
          res.user?.role === 'mahasiswa' ? null : activeCaseIdRef.current
        );
        syncCaseId(nextCaseId);
        return res.user;
      } catch (err) {
        const message = extractApiError(err, 'Nama pengguna atau kata sandi tidak sesuai.');
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [syncCaseId]
  );

  const quickSwitchRole = useCallback(
    async (role, userId) => {
      setLoading(true);
      setError(null);
      try {
        const currentSelectedCase = cases.find((item) => String(item.id) === String(activeCaseIdRef.current));
        const assignedUserIds = {
          mahasiswa: currentSelectedCase?.mahasiswa?.isDemo === false ? undefined : currentSelectedCase?.mahasiswaId,
          dosen_wali: currentSelectedCase?.dosenWali?.id,
          dospem_lain: currentSelectedCase?.dospemLain?.id,
          penguji: currentSelectedCase?.majelis?.penguji_utama?.id,
        };
        const targetUserId = userId ?? assignedUserIds[role];

        const res = await authApi.quickSwitch(role, targetUserId);
        persistSession(res.user, res.token);
        setUser(res.user);
        userRef.current = res.user;

        let nextCases = cases;
        if (nextCases.length === 0) {
          const caseRes = await skripsiApi.list();
          nextCases = caseRes.cases || [];
          setCases(nextCases);
        }

        const nextCaseId = resolveCaseId(
          nextCases,
          res.user,
          res.user?.role === 'mahasiswa' ? null : activeCaseIdRef.current
        );
        syncCaseId(nextCaseId);
        return res.user;
      } catch (err) {
        const message = extractApiError(err, 'Gagal mengganti peran aktor.');
        setError(message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [cases, syncCaseId]
  );

  const visibleCases = useMemo(() => casesForUser(cases, user), [cases, user]);

  const selectCase = useCallback(
    async (caseId) => {
      const target = visibleCases.find((item) => String(item.id) === String(caseId));
      if (!target) return;
      syncCaseId(target.id);

      if (
        userRef.current?.role === 'mahasiswa' &&
        target?.mahasiswaId &&
        String(target.mahasiswaId) !== String(userRef.current.id)
      ) {
        try {
          const res = await authApi.quickSwitch('mahasiswa', target.mahasiswaId);
          persistSession(res.user, res.token);
          setUser(res.user);
          userRef.current = res.user;
        } catch {
          // Keep selected case even if background actor sync fails
        }
      }
    },
    [visibleCases, syncCaseId]
  );

  const resetDemo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await externalApi.resetDemo();
      const nextCases = res.cases || (await skripsiApi.list()).cases || [];
      setCases(nextCases);
      const nextCaseId = resolveCaseId(
        nextCases,
        userRef.current,
        activeCaseIdRef.current
      );
      syncCaseId(nextCaseId);
      return nextCases;
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengatur ulang data demo.');
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [syncCaseId]);

  const logout = useCallback(() => {
    persistSession(null, null);
    persistActiveCaseId(null);
    setUser(null);
    userRef.current = null;
    setActiveCaseId(null);
    setError(null);
  }, []);

  const activeCase = useMemo(() => {
    return visibleCases.find((item) => String(item.id) === String(activeCaseId)) || visibleCases[0] || null;
  }, [visibleCases, activeCaseId]);

  const notifications = useMemo(
    () => getNotificationsForUser(cases, user),
    [cases, user]
  );

  useEffect(() => {
    if (!user?.role) {
      seenNotifKeyRef.current = null;
      return;
    }
    const signature = `${user.role}:${user.id ?? ''}`;
    const currentIds = new Set(notifications.map((n) => n.id));
    const prev = seenNotifKeyRef.current;

    if (!prev || prev.signature !== signature) {
      seenNotifKeyRef.current = { signature, ids: currentIds };
      if (user.role !== 'mahasiswa' && notifications.length > 0 && import.meta.env?.MODE !== 'test') {
        const first = notifications[0];
        toast.info(
          notifications.length === 1
            ? `${first.title}: ${first.studentName}`
            : `${notifications.length} pengajuan mahasiswa menunggu tindakan Anda`,
          { id: 'submission-notif' }
        );
      }
      return;
    }

    const newlyArrived = notifications.filter((n) => !prev.ids.has(n.id));
    seenNotifKeyRef.current = { signature, ids: currentIds };
    if (newlyArrived.length > 0 && import.meta.env?.MODE !== 'test') {
      const first = newlyArrived[0];
      toast.info(`${first.title}: ${first.studentName}`, { id: 'submission-notif' });
    }
  }, [notifications, user?.role, user?.id]);

  const value = useMemo(
    () => ({
      user,
      actors,
      lecturers,
      cases: visibleCases,
      activeCaseId: activeCase?.id ?? activeCaseId,
      activeCase,
      notifications,
      loading,
      error,
      login,
      quickSwitchRole,
      logout,
      refreshCases,
      selectCase,
      resetDemo,
    }),
    [
      user,
      actors,
      lecturers,
      visibleCases,
      activeCaseId,
      activeCase,
      notifications,
      loading,
      error,
      login,
      quickSwitchRole,
      logout,
      refreshCases,
      selectCase,
      resetDemo,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
