import React, { useState, useEffect, useRef } from 'react';
import { carregarDadosIniciais, salvarMaterias, salvarCiclo, salvarSimulados, salvarRevisoes, salvarHistorico, MATERIAS_PADRAO, CICLO_PADRAO, ajustarEMesclarMaterias, ajustarEMesclarCiclo, MATERIAS_ALIASES } from './data';
import { Materia, CicloEstudo, Simulado, RevisaoEspacada, LogSessao, StatusAula, Aula, LogSessaoBatchItem, RedacaoCorrigida } from './types';
import DashboardStats from './components/DashboardStats';
import CicloEstudoSeccao from './components/CicloEstudoSeccao';
import PlanejamentoSemanal from './components/PlanejamentoSemanal';
import CursosEstrategia from './components/CursosEstrategia';
import RevisoesEspacadas from './components/RevisoesEspacadas';
import SimuladosBanca from './components/SimuladosBanca';
import IADiagnostico from './components/IADiagnostico';
import DadosEBackup from './components/DadosEBackup';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, BookOpen, Clock, Calendar, Award, LogOut, CheckCircle, Flame, User, ListCollapse, ShieldAlert, RefreshCw, Play, Pause, Menu, X, Home, Compass, BarChart3, Scale, Sparkles, FileText, FileSearch, Database, MoreHorizontal, ChevronRight, Smartphone } from 'lucide-react';
import { supabase, isSupabaseConfigured, getAuthenticatedClient } from './lib/supabase';
import SupabaseAuthModal from './components/SupabaseAuthModal';
import { ModalInstalarPWA } from './components/ModalInstalarPWA';
import Homepage, { DEFAULT_CMS_CONTENT } from './components/Homepage';
import SuperAdminDashboard from './components/SuperAdminDashboard';
import CorrecaoRedacao from './components/CorrecaoRedacao';
import AnalisadorEditalTab from './components/AnalisadorEditalTab';
import EstatisticasDesempenho from './components/EstatisticasDesempenho';
import JurisprudenciaTCU from './components/JurisprudenciaTCU';
import { sincronizarRedacoesPendentes, obterHistoricoRedacoes } from './utils/redacaoService';
import { mergeHistoricoLogs, reconciliarAulasComHistoricoAtivo, resolveCanonicalMateriaId, extractCleanLogId, casarMateriaLog, isLogTcuLocal } from './utils/historicoMerger';
import { getHojeBrasiliaStr, formatarDataBrasilia } from './utils/dateUtils';
import { isAulaConcluidaEfetiva } from './utils/aulaUtils';
import { determinarStatusAulaReconciliada } from './utils/aulaStatusUtils';

const cleanUndefinedKeys = <T extends Record<string, any>>(obj: T): T => {
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) cleaned[k] = v;
  }
  return cleaned as T;
};

const reconciliarPreservandoManuais = (
  materiasBase: Materia[],
  histAnterior: LogSessao[],
  histLimpo: LogSessao[],
  uid?: string
): Materia[] => {
  const cleanIds = new Set((histLimpo || []).map(l => extractCleanLogId(l.id, uid)));
  const materiasComTombstone = Array.from(
    new Set(
      (histAnterior || [])
        .filter(l => l && l.id && !cleanIds.has(extractCleanLogId(l.id, uid)))
        .map(l => resolveCanonicalMateriaId(l.materiaId) || l.materiaId)
        .filter(Boolean)
    )
  );
  let reconciled = reconciliarAulasComHistoricoAtivo(materiasBase, histLimpo, undefined, {
    preservarStatusManualSemLog: true
  });
  if (materiasComTombstone.length > 0) {
    reconciled = reconciliarAulasComHistoricoAtivo(reconciled, histLimpo, materiasComTombstone);
  }
  return reconciled;
};

export default function App() {
  // Tombstones de logs excluídos para eliminação de efeito zumbi/ressurreição
  const deletedLogIdsRef = useRef<Set<string>>((() => {
    const s = new Set<string>(['log_1793910525590_0_uxp47', 'qc_1794051338794_o8hw0']);
    try {
      const raw = localStorage.getItem('superestrategico_deleted_log_ids');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) parsed.forEach(id => s.add(id));
      }
    } catch {}
    return s;
  })());

  // Estados Globais da Aplicação (inicializados de forma reconciliada com filtragem de tombstones)
  const [historico, setHistorico] = useState<LogSessao[]>(() => {
    const initHist = carregarDadosIniciais().historico;
    return mergeHistoricoLogs(initHist, [], undefined, deletedLogIdsRef.current);
  });
  const [materias, setMaterias] = useState<Materia[]>(() => {
    const init = carregarDadosIniciais();
    const cleanHist = mergeHistoricoLogs(init.historico, [], undefined, deletedLogIdsRef.current);
    return reconciliarPreservandoManuais(init.materias, init.historico, cleanHist);
  });
  const [ciclo, setCiclo] = useState<CicloEstudo | null>(() => carregarDadosIniciais().ciclo);
  const [simulados, setSimulados] = useState<Simulado[]>(() => carregarDadosIniciais().simulados);
  const [revisoes, setRevisoes] = useState<RevisaoEspacada[]>(() => carregarDadosIniciais().revisoes);
  const [materiaEditalAtivaId, setMateriaEditalAtivaId] = useState<string | undefined>(undefined);
  const [redacoesHistorico, setRedacoesHistorico] = useState<RedacaoCorrigida[]>(() => {
    try {
      const raw = localStorage.getItem('superestrategico_redacoes_historico');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const persistDeletedLogIds = (ids: Set<string>) => {
    try {
      localStorage.setItem('superestrategico_deleted_log_ids', JSON.stringify(Array.from(ids).slice(-2000)));
    } catch (e) {
      console.warn('Erro ao persistir deleted_log_ids:', e);
    }
  };

  // Refs sincronizadas para evitar problemas de stale closure em callbacks assíncronos de sync
  const materiasRef = useRef(materias);
  materiasRef.current = materias;
  const cicloRef = useRef(ciclo);
  cicloRef.current = ciclo;
  const simuladosRef = useRef(simulados);
  simuladosRef.current = simulados;
  const revisoesRef = useRef(revisoes);
  revisoesRef.current = revisoes;
  const historicoRef = useRef(historico);
  historicoRef.current = historico;
  const redacoesRef = useRef(redacoesHistorico);
  redacoesRef.current = redacoesHistorico;

  useEffect(() => {
    const carregarRedacoes = async () => {
      try {
        const reds = await obterHistoricoRedacoes();
        if (Array.isArray(reds) && reds.length > 0) {
          setRedacoesHistorico(reds);
        }
      } catch (err) {
        console.warn('Aviso ao carregar histórico de redações em App:', err);
      }
    };
    carregarRedacoes();

    const handleRedacoesUpdated = () => {
      try {
        const raw = localStorage.getItem('superestrategico_redacoes_historico');
        if (raw) {
          setRedacoesHistorico(JSON.parse(raw));
        }
      } catch (e) {
        console.error(e);
      }
    };

    window.addEventListener('superestrategico_redacoes_updated', handleRedacoesUpdated);
    return () => {
      window.removeEventListener('superestrategico_redacoes_updated', handleRedacoesUpdated);
    };
  }, []);

  // Estados do Supabase Cloud Sync
  const [userSession, setUserSession] = useState<any>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showInstalarModal, setShowInstalarModal] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [lastSyncCloudTime, setLastSyncCloudTime] = useState<string>(() => {
    return localStorage.getItem('superestrategico_last_sync_cloud_time') || '';
  });

  useEffect(() => {
    const handleCloudTimeUpdate = () => {
      const stored = localStorage.getItem('superestrategico_last_sync_cloud_time') || '';
      setLastSyncCloudTime(stored);
    };
    window.addEventListener('superestrategico_last_sync_cloud_time_updated', handleCloudTimeUpdate);
    return () => window.removeEventListener('superestrategico_last_sync_cloud_time_updated', handleCloudTimeUpdate);
  }, []);

  const loadPersistedSyncedLogIds = (): Set<string> => {
    try {
      const raw = localStorage.getItem('superestrategico_synced_log_ids');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch (e) {
      console.warn('Erro ao carregar syncedLogIds persistidos:', e);
    }
    return new Set();
  };

  const persistSyncedLogIds = (ids: Set<string>) => {
    try {
      const arr = Array.from(ids);
      const toSave = arr.length > 2000 ? arr.slice(arr.length - 2000) : arr;
      localStorage.setItem('superestrategico_synced_log_ids', JSON.stringify(toSave));
    } catch (e) {
      console.warn('Erro ao persistir syncedLogIds:', e);
    }
  };
  
  const syncedLogIds = useRef<Set<string>>(loadPersistedSyncedLogIds());
  // Flag booleana para evitar ciclo de auto-sync durante download/sincronização de dados da nuvem
  const isSyncingFromCloud = useRef(false);
  // Lock single-flight para evitar concorrência em sendDadosToCloud / refreshSession (rotação de refresh_token)
  const isSendingToCloudRef = useRef(false);
  const pendingSendToCloudRef = useRef<{ userId?: string } | null>(null);
  // Colunas detectadas como ausentes no schema cache do Supabase (PGRST204) — persistido para evitar HTTP 400 repetido
  const schemaMissingColumnsRef = useRef<Set<string>>((() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('superestrategico_schema_missing_cols') : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set<string>(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set<string>();
    }
  })());
  const markSchemaMissingColumn = (col: string) => {
    schemaMissingColumnsRef.current.add(col);
    try {
      localStorage.setItem('superestrategico_schema_missing_cols', JSON.stringify(Array.from(schemaMissingColumnsRef.current)));
    } catch {
      // ignore storage quota errors
    }
  };
  // Estado de erro de sync visível ao usuário
  const [syncError, setSyncError] = useState<{ friendly: string; technical: string } | null>(null);
  // Estado de sucesso de sync visível ao usuário
  const [showSyncSuccessToast, setShowSyncSuccessToast] = useState(false);
  const syncSuccessTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [qcToast, setQcToast] = useState<{ questionId: string; resultado: string; materiaSigla?: string } | null>(null);
  const qcToastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const onQcReceived = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.questionId) return;
      setQcToast({
        questionId: String(detail.questionId),
        resultado: String(detail.resultado || 'ACERTO').toUpperCase(),
        materiaSigla: detail.materiaSigla ? String(detail.materiaSigla) : undefined
      });
      if (qcToastTimeoutRef.current) clearTimeout(qcToastTimeoutRef.current);
      qcToastTimeoutRef.current = setTimeout(() => setQcToast(null), 4000);
    };
    window.addEventListener('qconcursos_question_received', onQcReceived);
    return () => {
      window.removeEventListener('qconcursos_question_received', onQcReceived);
      if (qcToastTimeoutRef.current) clearTimeout(qcToastTimeoutRef.current);
    };
  }, []);

  const isAuthOrRlsError = (err: any): boolean => {
    if (!err) return false;
    const code = String(err.code || err.status || '');
    const msg = String(err.message || err.error_description || err.details || (typeof err === 'string' ? err : ''));
    return (
      code === '42501' ||
      code === 'PGRST301' ||
      code === '401' ||
      code === '403' ||
      err.status === 401 ||
      err.status === 403 ||
      err.statusCode === 401 ||
      err.statusCode === 403 ||
      msg.includes('42501') ||
      msg.toUpperCase().includes('PGRST301') ||
      msg.toLowerCase().includes('row-level security') ||
      msg.toLowerCase().includes('violates row-level security policy')
    );
  };

  const getFriendlySyncErrorMessage = (err: any): { friendly: string; technical: string } => {
    const rawMsg = err?.message || err?.error_description || (typeof err === 'string' ? err : JSON.stringify(err)) || '';
    const errCode = String(err?.code || err?.status || '');
    
    // Suprimir código 42501 e mensagens técnicas intimidantes de RLS/Auth para o usuário
    if (isAuthOrRlsError(err) || rawMsg.includes('42501') || rawMsg.toLowerCase().includes('row-level security')) {
      return {
        friendly: "Sua sessão expirou ou não está autenticada. Faça login novamente para sincronizar com a nuvem.",
        technical: "Sessão de usuário expirada ou não autenticada no servidor."
      };
    }

    // Sanitização defensiva contra vazamento acidental de RLS ou 42501
    const sanitizedErrMsg = rawMsg
      .replace(/new row violates row-level security policy[^\n]*/gi, 'Acesso não autorizado na nuvem')
      .replace(/\[?42501\]?:?\s*/g, '');

    const technical = `${errCode && errCode !== '42501' ? `[${errCode}]: ` : ''}${sanitizedErrMsg}`;
    let friendly = "Ocorreu um erro ao sincronizar suas alterações com a nuvem.";
    
    if (errCode === 'PGRST204') {
      friendly = "O banco de dados da nuvem possui colunas pendentes de atualização no Supabase. Os dados continuam salvos localmente e foram alocados em backup seguro.";
    } else if (errCode === 'PGRST116') {
      friendly = "Configuração incompleta no banco de dados. Contate o suporte técnico.";
    } else if (errCode === '23502') {
      friendly = "Seu progresso ou ciclo possui campos incompletos. Tente redefinir seus dados de estudos.";
    } else if (rawMsg.toLowerCase().includes('fetch') || rawMsg.toLowerCase().includes('network') || errCode === 'TypeError') {
      friendly = "Não foi possível conectar ao servidor. Suas alterações foram salvas localmente.";
    }
    
    return { friendly, technical };
  };

  // Estados do SaaS e Super Admin
  const [userProfile, setUserProfile] = useState<any>(null);
  const [cmsContent, setCmsContent] = useState<any>(null);

  // Obter e validar sessão ativa no Supabase (renovando proativamente se expirada ou prestes a expirar)
  const getValidSession = async (): Promise<any | null> => {
    if (!isSupabaseConfigured) return null;
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr) {
        console.warn('Aviso ao obter sessão no Supabase:', sessionErr);
        return null;
      }

      let session = sessionData?.session;
      if (!session) return null;

      // Se a sessão expirou ou está a menos de 60 segundos de expirar, tenta renovar proativamente
      const isExpiredOrExpiring = session.expires_at && (session.expires_at * 1000 < Date.now() + 60000);
      if (isExpiredOrExpiring) {
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshed?.session) {
          session = refreshed.session;
          setUserSession(session);
        } else {
          console.warn('refreshSession falhou:', refreshErr);
          return null;
        }
      }

      if (!session.access_token || !session.user?.id) {
        return null;
      }

      return session;
    } catch (err) {
      console.warn('Exceção ao validar sessão no Supabase:', err);
      return null;
    }
  };

  const fetchAndSetProfile = async (userId: string, userEmail?: string, accessToken?: string) => {
    if (!isSupabaseConfigured) return;
    try {
      let token = accessToken;
      if (!token) {
        const session = await getValidSession();
        token = session?.access_token;
      }
      const client = token ? getAuthenticatedClient(token) : supabase;

      const { data: profile, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      
      if (error) {
        console.warn('Aviso ao buscar perfil no Supabase:', error);
      }

      if (profile) {
        setUserProfile(profile);
        // Atualizar last_login de forma assíncrona (não bloqueante)
        Promise.resolve(
          client
            .from('profiles')
            .update({ last_login: new Date().toISOString() })
            .eq('id', userId)
        ).catch(() => {});
        return;
      }

      // Perfil não encontrado: tentar criar perfil manualmente caso a trigger de auth atrase
      const emailVal = userEmail || '';
      const { data: newProfile, error: insertError } = await client
        .from('profiles')
        .insert({ 
          id: userId, 
          email: emailVal, 
          is_super_admin: false, 
          subscription_status: 'ativo' 
        })
        .select()
        .maybeSingle();

      if (!insertError && newProfile) {
        setUserProfile(newProfile);
        return;
      }

      // Em qualquer caso de erro ou restrição de RLS, define perfil padrão ativo local para nunca travar a interface do aluno
      setUserProfile({
        id: userId,
        email: userEmail || '',
        is_super_admin: false,
        subscription_status: 'ativo'
      });
    } catch (err) {
      console.warn('Exceção ao buscar perfil:', err);
      setUserProfile({
        id: userId,
        email: userEmail || '',
        is_super_admin: false,
        subscription_status: 'ativo'
      });
    }
  };

  // Carregar dados no mount e gerenciar autenticação
  useEffect(() => {
    // Carrega o CMS
    if (isSupabaseConfigured) {
      supabase
        .from('cms_settings')
        .select('*')
        .eq('id', 'global')
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) {
            console.error('Erro ao carregar CMS do Supabase:', error);
            setCmsContent(DEFAULT_CMS_CONTENT);
          } else if (data && data.content) {
            setCmsContent(data.content);
          } else {
            setCmsContent(DEFAULT_CMS_CONTENT);
          }
        });
    } else {
      setCmsContent(DEFAULT_CMS_CONTENT);
    }

    if (isSupabaseConfigured) {
      // 1. Obter e validar sessão atual de forma proativa
      getValidSession().then((session) => {
        if (session) {
          setUserSession(session);
          setShowAuthModal(false);
          if (!isSyncingFromCloud.current) {
            syncDadosFromCloud(session.user.id);
          }
          fetchAndSetProfile(session.user.id, session.user.email, session.access_token);
        }
      });

      // 2. Ouvir mudanças de autenticação
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'INITIAL_SESSION') {
          if (session) {
            const isExpired = session.expires_at && (session.expires_at * 1000 <= Date.now());
            if (isExpired) {
              setUserSession(null);
            } else {
              setUserSession(session);
              setShowAuthModal(false);
              fetchAndSetProfile(session.user.id, session.user.email, session.access_token);
            }
          }
          return;
        }

        if (event === 'SIGNED_OUT') {
          setUserSession(null);
          setUserProfile(null);
          setSyncError(null);
          setShowAuthModal(false);
          localStorage.removeItem('superestrategico_last_sync_cloud_time');
          localStorage.removeItem('superestrategico_last_sync_time_raw');
          setLastSyncCloudTime('');
          window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));
          isSyncingFromCloud.current = false;
          syncedLogIds.current.clear();
          localStorage.removeItem('superestrategico_synced_log_ids');
          return;
        }

        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          if (session) {
            setUserSession(session);
            setShowAuthModal(false);
            setSyncError(null);
            if (!isSyncingFromCloud.current) {
              syncDadosFromCloud(session.user.id);
            }
            fetchAndSetProfile(session.user.id, session.user.email, session.access_token);
          }
        }
      });

      return () => subscription.unsubscribe();
    }
  }, []);

  // Limpar timer de sucesso ao desmontar
  useEffect(() => {
    return () => {
      if (syncSuccessTimeoutRef.current) {
        clearTimeout(syncSuccessTimeoutRef.current);
      }
    };
  }, []);

  // Ref sincronizada para userSession em listeners permanentes
  const userSessionRef = useRef<any>(userSession);
  userSessionRef.current = userSession;

  // Refs de calibração temporal e controle de revisão autoritativa do Hub Local
  const serverTimeOffsetRef = useRef<number>(0);
  const lastLiveSyncRevisionRef = useRef<number>(0);
  const lastLiveSyncUpdateMsRef = useRef<number>(0);
  const lastServerBootIdRef = useRef<string>('');
  const lastLiveSyncPacketUpdatedAtRef = useRef<number>(0);
  const lastLocalActionMsRef = useRef<number>(0);
  const hasCompletedInitialSyncRef = useRef<boolean>(false);

  // Identificador único desta instância/dispositivo (MacBook vs Smartphone) para evitar loop de eco
  const deviceIdRef = useRef<string>(
    (() => {
      try {
        const saved = sessionStorage.getItem('superestrategico_device_id');
        if (saved) return saved;
        const generated = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('superestrategico_device_id', generated);
        return generated;
      } catch {
        return `dev_${Date.now()}`;
      }
    })()
  );

  // Estado reativo para a Barra de Foco Sincronizado (visível quando o usuário navega em outras abas enquanto estuda no outro dispositivo)
  const [liveFocusSummary, setLiveFocusSummary] = useState<{
    rodando: boolean;
    segundos: number;
    modoRegressivo: boolean;
    acertos: number;
    erros: number;
    modalOpen: boolean;
  }>({
    rodando: false,
    segundos: 0,
    modoRegressivo: false,
    acertos: 0,
    erros: 0,
    modalOpen: false
  });

  // Helper para ler e deserializar JSON do localStorage com segurança
  const getLocalStorageItemJson = (key: string) => {
    const item = localStorage.getItem(key);
    if (!item) return null;
    try {
      return JSON.parse(item);
    } catch {
      return item;
    }
  };

  // Constrói o snapshot atualizado das configurações do cronômetro/gabarito (calculando o tempo real por âncora monotônica)
  const buildLiveConfiguracoes = () => {
    let timerSegundos = parseInt(localStorage.getItem('superestrategico_timer_segundos') || '0', 10) || 0;
    const timerRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
    const timerModoRegressivo = localStorage.getItem('superestrategico_timer_modo_regressivo') === 'true';
    let timerUltimoTick = parseInt(localStorage.getItem('superestrategico_timer_timestamp_ultimo_tick') || '0', 10) || null;
    const anchorMs = parseInt(localStorage.getItem('superestrategico_timer_anchor_ms') || '0', 10) || 0;
    const baseSec = parseInt(localStorage.getItem('superestrategico_timer_base_segundos') || '0', 10);

    if (timerRodando) {
      if (anchorMs > 0 && !isNaN(baseSec)) {
        const elapsedSec = Math.max(0, Math.floor((Date.now() - anchorMs) / 1000));
        timerSegundos = timerModoRegressivo
          ? Math.max(0, baseSec - elapsedSec)
          : baseSec + elapsedSec;
        timerUltimoTick = Date.now();
        localStorage.setItem('superestrategico_timer_segundos', timerSegundos.toString());
        localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', timerUltimoTick.toString());
      } else if (timerUltimoTick && timerUltimoTick > 0) {
        const deltaSec = Math.max(0, Math.floor((Date.now() - timerUltimoTick) / 1000));
        if (deltaSec >= 1) {
          timerSegundos = timerModoRegressivo
            ? Math.max(0, timerSegundos - deltaSec)
            : timerSegundos + deltaSec;
          timerUltimoTick = Date.now();
          localStorage.setItem('superestrategico_timer_segundos', timerSegundos.toString());
          localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', timerUltimoTick.toString());
        }
      }
    }

    return {
      sender_device_id: deviceIdRef.current,
      timer_segundos: timerSegundos,
      timer_base_segundos: !isNaN(baseSec) ? baseSec : timerSegundos,
      timer_modo_regressivo: timerModoRegressivo,
      timer_rodando: timerRodando,
      timer_timestamp_inicio: parseInt(localStorage.getItem('superestrategico_timer_timestamp_inicio') || '0', 10) || null,
      timer_timestamp_ultimo_tick: timerUltimoTick,
      timer_gabarito_multi_aulas: getLocalStorageItemJson('superestrategico_timer_gabarito_multi_aulas') || {},
      timer_aulas_foco_ids: getLocalStorageItemJson('superestrategico_timer_aulas_foco_ids') || [],
      timer_aula_selecionada_id: localStorage.getItem('superestrategico_timer_aula_selecionada_id') || '',
      timer_hora_inicio: localStorage.getItem('superestrategico_timer_hora_inicio'),
      timer_hora_fim: localStorage.getItem('superestrategico_timer_hora_fim'),
      timer_correct_list: getLocalStorageItemJson('superestrategico_timer_correct_list') || [],
      timer_wrong_list: getLocalStorageItemJson('superestrategico_timer_wrong_list') || [],
      timer_limite_questoes: parseInt(localStorage.getItem('superestrategico_timer_limite_questoes') || '50', 10),
      timer_modal_open: localStorage.getItem('superestrategico_timer_modal_open') === 'true',
      ia_diagnostico_recente: localStorage.getItem('superestrategico_ia_diagnostico_recente'),
      github_token: localStorage.getItem('superestrategico_github_token') || '',
      github_gist_id: localStorage.getItem('superestrategico_github_gist_id') || '',
      user_gemini_api_key: localStorage.getItem('superestrategico_user_gemini_api_key') || '',
      gemini_token_logs: getLocalStorageItemJson('superestrategico_gemini_token_logs') || [],
      planejamento_semanal: getLocalStorageItemJson('superestrategico_planejamento_semanal'),
      data_prova: localStorage.getItem('superestrategico_data_prova') || '2027-06-29T13:00:00',
      meta_aulas_semana: Math.max(1, Number(localStorage.getItem('superestrategico_meta_aulas_semana')) || 6),
      meta_assertividade: Math.min(100, Math.max(1, Number(localStorage.getItem('superestrategico_meta_assertividade')) || 90)),
      edital_ciclos_fechados: parseInt(localStorage.getItem('superestrategico_edital_ciclos_fechados') || '0', 10),
      modo_revisao: localStorage.getItem('superestrategico_modo_revisao') || 'ciclo_disciplina',
      flashcards_custom: getLocalStorageItemJson('superestrategico_flashcards_custom') || [],
      flashcards_inventory: getLocalStorageItemJson('superflash_inventory') || null,
      jurisprudencia_favoritos: getLocalStorageItemJson('superestrategico_jurisprudencia_favoritos') || {},
      redacao_recente: localStorage.getItem('superestrategico_redacao_recente') || '',
      ia_checklist_status: getLocalStorageItemJson('superestrategico_ia_checklist_status') || {},
      deleted_log_ids: Array.from(deletedLogIdsRef.current).slice(-2000)
    };
  };

  // Absorve tombstones vindos da nuvem ou do Hub SSE antes de mesclar histórico, impedindo ressurreição de logs excluídos (ACH-F10-02/03)
  const absorverTombstonesRemotos = (remoteIds?: any, activeUid?: string) => {
    if (!Array.isArray(remoteIds) || remoteIds.length === 0) return false;
    const uid = activeUid || userSessionRef.current?.user?.id || '';
    let addedNew = false;
    remoteIds.forEach((rawId: any) => {
      if (!rawId || typeof rawId !== 'string') return;
      const clean = extractCleanLogId(rawId, uid);
      if (!deletedLogIdsRef.current.has(rawId)) {
        deletedLogIdsRef.current.add(rawId);
        addedNew = true;
      }
      if (clean && !deletedLogIdsRef.current.has(clean)) {
        deletedLogIdsRef.current.add(clean);
        addedNew = true;
      }
      if (uid && clean && !deletedLogIdsRef.current.has(`${uid}_${clean}`)) {
        deletedLogIdsRef.current.add(`${uid}_${clean}`);
        addedNew = true;
      }
    });
    if (addedNew) {
      persistDeletedLogIds(deletedLogIdsRef.current);
      const filtered = mergeHistoricoLogs(historicoRef.current, [], uid, deletedLogIdsRef.current);
      if (filtered.length !== historicoRef.current.length) {
        historicoRef.current = filtered;
        setHistorico(filtered);
        salvarHistorico(filtered);
      }
    }
    return addedNew;
  };

  // Atualiza o resumo da barra de foco ao vivo
  const refreshLiveFocusSummaryFromStorage = () => {
    const conf = buildLiveConfiguracoes();
    const gabaritoMap = (conf.timer_gabarito_multi_aulas || {}) as Record<string, { acertos?: number[]; erros?: number[] }>;
    let totAcertos = 0;
    let totErros = 0;
    const keys = Object.keys(gabaritoMap);
    if (keys.length > 0) {
      keys.forEach(k => {
        totAcertos += gabaritoMap[k]?.acertos?.length || 0;
        totErros += gabaritoMap[k]?.erros?.length || 0;
      });
    } else {
      totAcertos = Array.isArray(conf.timer_correct_list) ? conf.timer_correct_list.length : 0;
      totErros = Array.isArray(conf.timer_wrong_list) ? conf.timer_wrong_list.length : 0;
    }

    setLiveFocusSummary({
      rodando: conf.timer_rodando,
      segundos: conf.timer_segundos,
      modoRegressivo: conf.timer_modo_regressivo,
      acertos: totAcertos,
      erros: totErros,
      modalOpen: Boolean(conf.timer_modal_open)
    });
  };

  // Helper para aplicar configurações salvas no localStorage e notificar componentes montados em tempo real
  const aplicarConfiguracoesLocais = (
    conf: any,
    scope?: string,
    serverNowMs?: number,
    allowSameDevice = false
  ) => {
    if (!conf) return;
    if (!allowSameDevice && conf.sender_device_id && conf.sender_device_id === deviceIdRef.current) {
      return;
    }

    const prevSyncingFlag = isSyncingFromCloud.current;
    isSyncingFromCloud.current = true;
    try {
      const nowMs = Date.now();
      const localRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
      const hasLocalGabarito = localStorage.getItem('superestrategico_timer_gabarito_multi_aulas') !== null;

      const shouldUpdateGabarito =
        scope !== 'timer' ||
        allowSameDevice ||
        !hasLocalGabarito;

      // Protege cronômetro local em execução contra snapshots estáticos (scope !== 'timer') com timer parado
      const incomingStaticOverwriteWhileRunning =
        localRodando &&
        scope !== 'timer' &&
        !allowSameDevice &&
        conf.timer_rodando === false &&
        Number(conf.timer_segundos) > 0;

      const shouldUpdateTimer =
        !incomingStaticOverwriteWhileRunning &&
        (
          scope !== 'gabarito' ||
          allowSameDevice ||
          localRodando !== Boolean(conf.timer_rodando)
        );

      // 1. Campos de Gabarito e Aula Selecionada
    if (shouldUpdateGabarito) {
      if (conf.timer_gabarito_multi_aulas !== undefined && conf.timer_gabarito_multi_aulas !== null) {
        localStorage.setItem('superestrategico_timer_gabarito_multi_aulas', JSON.stringify(conf.timer_gabarito_multi_aulas));
      }
      if (conf.timer_aulas_foco_ids !== undefined && conf.timer_aulas_foco_ids !== null) {
        localStorage.setItem('superestrategico_timer_aulas_foco_ids', JSON.stringify(conf.timer_aulas_foco_ids));
      }
      if (conf.timer_aula_selecionada_id !== undefined && conf.timer_aula_selecionada_id !== null) {
        localStorage.setItem('superestrategico_timer_aula_selecionada_id', conf.timer_aula_selecionada_id);
      }
      if (conf.timer_correct_list !== undefined && conf.timer_correct_list !== null) {
        localStorage.setItem('superestrategico_timer_correct_list', JSON.stringify(conf.timer_correct_list));
      }
      if (conf.timer_wrong_list !== undefined && conf.timer_wrong_list !== null) {
        localStorage.setItem('superestrategico_timer_wrong_list', JSON.stringify(conf.timer_wrong_list));
      }
      if (conf.timer_limite_questoes !== undefined && conf.timer_limite_questoes !== null) {
        localStorage.setItem('superestrategico_timer_limite_questoes', conf.timer_limite_questoes.toString());
      }
    }

    // 2. Campos de Cronômetro (preservados intactos quando o escopo for exclusivamente 'gabarito' e o estado de execução já estiver alinhado)
    if (shouldUpdateTimer) {
      if (conf.timer_modo_regressivo !== undefined && conf.timer_modo_regressivo !== null) {
        localStorage.setItem('superestrategico_timer_modo_regressivo', conf.timer_modo_regressivo.toString());
      }
      if (conf.timer_rodando !== undefined && conf.timer_rodando !== null) {
        localStorage.setItem('superestrategico_timer_rodando', conf.timer_rodando.toString());
      }
      if (conf.timer_segundos !== undefined && conf.timer_segundos !== null) {
        let syncedSec = Number(conf.timer_segundos) || 0;
        const baseSec = Number(conf.timer_base_segundos ?? syncedSec) || 0;

        if (conf.timer_rodando) {
          if (conf.timer_anchor_server_ms && serverNowMs && Number(conf.timer_anchor_server_ms) > 0) {
            const elapsedServerMs = Math.max(0, Number(serverNowMs) - Number(conf.timer_anchor_server_ms));
            const clientAnchorMs = nowMs - elapsedServerMs;
            localStorage.setItem('superestrategico_timer_anchor_ms', clientAnchorMs.toString());
            localStorage.setItem('superestrategico_timer_base_segundos', baseSec.toString());
            const elapsedSec = Math.floor(elapsedServerMs / 1000);
            syncedSec = conf.timer_modo_regressivo
              ? Math.max(0, baseSec - elapsedSec)
              : baseSec + elapsedSec;
          } else {
            localStorage.setItem('superestrategico_timer_anchor_ms', nowMs.toString());
            localStorage.setItem('superestrategico_timer_base_segundos', syncedSec.toString());
          }
          localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', nowMs.toString());
        } else {
          localStorage.removeItem('superestrategico_timer_anchor_ms');
          localStorage.setItem('superestrategico_timer_base_segundos', syncedSec.toString());
          if (conf.timer_timestamp_ultimo_tick) {
            localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', conf.timer_timestamp_ultimo_tick.toString());
          } else {
            localStorage.removeItem('superestrategico_timer_timestamp_ultimo_tick');
          }
        }
        localStorage.setItem('superestrategico_timer_segundos', syncedSec.toString());
      }

      if (conf.timer_timestamp_inicio !== undefined) {
        if (conf.timer_timestamp_inicio) localStorage.setItem('superestrategico_timer_timestamp_inicio', conf.timer_timestamp_inicio.toString());
        else localStorage.removeItem('superestrategico_timer_timestamp_inicio');
      }
      if (conf.timer_hora_inicio !== undefined) {
        if (conf.timer_hora_inicio) localStorage.setItem('superestrategico_timer_hora_inicio', conf.timer_hora_inicio);
        else localStorage.removeItem('superestrategico_timer_hora_inicio');
      }
      if (conf.timer_hora_fim !== undefined) {
        if (conf.timer_hora_fim) localStorage.setItem('superestrategico_timer_hora_fim', conf.timer_hora_fim);
        else localStorage.removeItem('superestrategico_timer_hora_fim');
      }
      if (localStorage.getItem('superestrategico_timer_modal_open') === null && conf.timer_modal_open !== undefined && conf.timer_modal_open !== null) {
        localStorage.setItem('superestrategico_timer_modal_open', conf.timer_modal_open.toString());
      }
    }

    if (conf.ia_diagnostico_recente !== undefined) {
      if (conf.ia_diagnostico_recente) localStorage.setItem('superestrategico_ia_diagnostico_recente', conf.ia_diagnostico_recente);
      else localStorage.removeItem('superestrategico_ia_diagnostico_recente');
    }
    if (conf.github_token !== undefined && conf.github_token !== null) localStorage.setItem('superestrategico_github_token', conf.github_token);
    if (conf.github_gist_id !== undefined && conf.github_gist_id !== null) localStorage.setItem('superestrategico_github_gist_id', conf.github_gist_id);
    if (conf.user_gemini_api_key !== undefined && conf.user_gemini_api_key !== null) {
      if (conf.user_gemini_api_key) localStorage.setItem('superestrategico_user_gemini_api_key', conf.user_gemini_api_key);
      else localStorage.removeItem('superestrategico_user_gemini_api_key');
    }
    if (conf.gemini_token_logs !== undefined && conf.gemini_token_logs !== null) {
      localStorage.setItem('superestrategico_gemini_token_logs', JSON.stringify(conf.gemini_token_logs));
      window.dispatchEvent(new Event('superestrategico_tokens_updated'));
    }
    if (conf.planejamento_semanal && typeof conf.planejamento_semanal === 'object') {
      localStorage.setItem('superestrategico_planejamento_semanal', JSON.stringify(conf.planejamento_semanal));
      window.dispatchEvent(new Event('superestrategico_planejamento_updated'));
    }
    if (conf.data_prova !== undefined && conf.data_prova !== null) {
      localStorage.setItem('superestrategico_data_prova', conf.data_prova);
    }
    if (conf.meta_aulas_semana !== undefined && conf.meta_aulas_semana !== null) {
      const safeMeta = Math.max(1, Number(conf.meta_aulas_semana) || 6);
      localStorage.setItem('superestrategico_meta_aulas_semana', safeMeta.toString());
    }
    if (conf.meta_assertividade !== undefined && conf.meta_assertividade !== null && String(conf.meta_assertividade).trim() !== '') {
      const parsedMetaAssert = Number(conf.meta_assertividade);
      const safeMetaAssert = Number.isFinite(parsedMetaAssert) ? Math.min(100, Math.max(50, Math.round(parsedMetaAssert))) : 90;
      const prevMetaAssert = localStorage.getItem('superestrategico_meta_assertividade');
      localStorage.setItem('superestrategico_meta_assertividade', safeMetaAssert.toString());
      if (prevMetaAssert !== safeMetaAssert.toString()) {
        window.dispatchEvent(new Event('superestrategico_config_updated'));
      }
    }
    if (conf.edital_ciclos_fechados !== undefined && conf.edital_ciclos_fechados !== null) {
      localStorage.setItem('superestrategico_edital_ciclos_fechados', conf.edital_ciclos_fechados.toString());
    }
    if (conf.modo_revisao === 'ciclo_disciplina' || conf.modo_revisao === 'ebbinghaus_srs') {
      localStorage.setItem('superestrategico_modo_revisao', conf.modo_revisao);
    }
    if (conf.flashcards_custom !== undefined && conf.flashcards_custom !== null) {
      localStorage.setItem('superestrategico_flashcards_custom', JSON.stringify(conf.flashcards_custom));
    }
    if (conf.flashcards_inventory !== undefined && conf.flashcards_inventory !== null) {
      try {
        localStorage.setItem('superflash_inventory', JSON.stringify(conf.flashcards_inventory));
        window.dispatchEvent(new Event('superflash_inventory_updated'));
      } catch (err) {
        console.warn('Falha ao persistir superflash_inventory no localStorage:', err);
      }
    }
    if (conf.jurisprudencia_favoritos !== undefined && conf.jurisprudencia_favoritos !== null) {
      localStorage.setItem('superestrategico_jurisprudencia_favoritos', JSON.stringify(conf.jurisprudencia_favoritos));
    }
    if (conf.redacao_recente !== undefined && conf.redacao_recente !== null) {
      localStorage.setItem('superestrategico_redacao_recente', conf.redacao_recente);
    }
    if (conf.ia_checklist_status !== undefined && conf.ia_checklist_status !== null) {
      localStorage.setItem('superestrategico_ia_checklist_status', JSON.stringify(conf.ia_checklist_status));
    }
    if (Array.isArray(conf.deleted_log_ids) && conf.deleted_log_ids.length > 0) {
      absorverTombstonesRemotos(conf.deleted_log_ids);
    }
    const safeMetaFinal = conf.meta_aulas_semana !== undefined && conf.meta_aulas_semana !== null
      ? Math.max(1, Number(conf.meta_aulas_semana) || 6)
      : Math.max(1, Number(localStorage.getItem('superestrategico_meta_aulas_semana')) || 6);
    window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
      detail: { data_prova: conf.data_prova, meta_aulas_semana: safeMetaFinal, edital_ciclos_fechados: conf.edital_ciclos_fechados }
    }));

      const effectiveScope = shouldUpdateTimer && shouldUpdateGabarito ? 'full' : scope;
      refreshLiveFocusSummaryFromStorage();
      window.dispatchEvent(new CustomEvent('superestrategico_remote_sync', { detail: { ...conf, scope: effectiveScope } }));
    } finally {
      isSyncingFromCloud.current = prevSyncingFlag;
    }
  };

  const mesclarRevisoes = (remoteRevisoes: any[] = [], localRevisoes: any[] = []): RevisaoEspacada[] => {
    const mergedRevisoesMap = new Map<string, any>();
    (Array.isArray(remoteRevisoes) ? remoteRevisoes : []).forEach((r: any) => {
      if (r && r.id) mergedRevisoesMap.set(r.id, r);
    });
    (Array.isArray(localRevisoes) ? localRevisoes : []).forEach((local: any) => {
      if (!local || !local.id) return;
      const remote = mergedRevisoesMap.get(local.id);
      if (!remote) {
        mergedRevisoesMap.set(local.id, local);
        return;
      }
      const localHistLen = Array.isArray(local.historico) ? local.historico.length : 0;
      const remoteHistLen = Array.isArray(remote.historico) ? remote.historico.length : 0;
      const localLastTs = localHistLen > 0 ? (new Date(local.historico[localHistLen - 1]?.data || 0).getTime() || 0) : 0;
      const remoteLastTs = remoteHistLen > 0 ? (new Date(remote.historico[remoteHistLen - 1]?.data || 0).getTime() || 0) : 0;

      const preferLocal =
        (Boolean(local.concluida) && !Boolean(remote.concluida)) ||
        (Boolean(local.concluida) === Boolean(remote.concluida) && (local.etapa || 0) > (remote.etapa || 0)) ||
        (Boolean(local.concluida) === Boolean(remote.concluida) && (local.etapa || 0) === (remote.etapa || 0) && (localLastTs > remoteLastTs || (localLastTs === remoteLastTs && localHistLen > remoteHistLen)));

      if (preferLocal) {
        mergedRevisoesMap.set(local.id, local);
      }
    });
    return Array.from(mergedRevisoesMap.values());
  };

  const mesclarTopicosMateriasComLocal = (incomingMats: Materia[], localMats: Materia[]): Materia[] => {
    if (!localMats || localMats.length === 0) return incomingMats;
    return incomingMats.map((incMat: Materia) => {
      const localMat = localMats.find(m => m.id === incMat.id || (m.sigla && incMat.sigla && m.sigla.toUpperCase() === incMat.sigla.toUpperCase()));
      if (!localMat || !incMat.aulas) return incMat;
      const mergedAulas = incMat.aulas.map((incAula: Aula) => {
        const localAula = localMat.aulas?.find(a => a.id === incAula.id || a.numero === incAula.numero);
        const isIncomingReset =
          (Number(incAula.horasEstudadas) || 0) === 0 &&
          (Number(incAula.questoesResolvidas) || 0) === 0 &&
          (!incAula.status || incAula.status === StatusAula.NaoIniciado);

        if (localAula?.topicos && localAula.topicos.length > 0 && (!incAula.topicos || incAula.topicos.length === 0)) {
          return {
            ...incAula,
            topicos: isIncomingReset
              ? localAula.topicos.map(t => ({ ...t, concluido: false, questoesResolvidas: undefined, questoesAcertadas: undefined, questoesErradas: undefined }))
              : localAula.topicos,
            tags: (incAula.tags && incAula.tags.length > 0) ? incAula.tags : localAula.tags,
            sumarioRaw: incAula.sumarioRaw || localAula.sumarioRaw,
            professor: incAula.professor || localAula.professor,
            modulo: incAula.modulo || localAula.modulo
          };
        }
        if (localAula?.topicos && localAula.topicos.length > 0 && incAula.topicos && incAula.topicos.length > 0) {
          const localTopMap = new Map<string, any>(localAula.topicos.map((t: any) => [t.id, t]));
          const mergedTopicos = incAula.topicos.map((incT: any) => {
            const locT = localTopMap.get(incT.id);
            if (!locT) return incT;
            if (isIncomingReset) {
              return {
                ...locT,
                ...incT,
                concluido: Boolean(incT.concluido),
                questoesResolvidas: incT.questoesResolvidas > 0 ? incT.questoesResolvidas : undefined,
                questoesAcertadas: incT.questoesResolvidas > 0 ? incT.questoesAcertadas : undefined,
                questoesErradas: incT.questoesResolvidas > 0 ? incT.questoesErradas : undefined
              };
            }
            const ac = incT.questoesAcertadas !== undefined ? (incT.questoesAcertadas || 0) : (locT.questoesAcertadas || 0);
            const er = incT.questoesErradas !== undefined ? (incT.questoesErradas || 0) : (locT.questoesErradas || 0);
            const res = incT.questoesResolvidas !== undefined
              ? Math.max(incT.questoesResolvidas || 0, ac + er)
              : Math.max(locT.questoesResolvidas || 0, ac + er);
            return {
              ...locT,
              ...incT,
              concluido: Boolean(incT.concluido !== undefined ? incT.concluido : locT.concluido),
              questoesAcertadas: res > 0 ? ac : undefined,
              questoesErradas: res > 0 ? er : undefined,
              questoesResolvidas: res > 0 ? res : undefined
            };
          });
          return {
            ...incAula,
            topicos: mergedTopicos,
            tags: (incAula.tags && incAula.tags.length > 0) ? incAula.tags : localAula.tags,
            sumarioRaw: incAula.sumarioRaw || localAula.sumarioRaw,
            professor: incAula.professor || localAula.professor,
            modulo: incAula.modulo || localAula.modulo
          };
        }
        return incAula;
      });
      return {
        ...incMat,
        aulas: mergedAulas
      };
    });
  };

  const syncLocalTimerAnchorFromServer = (timerConf: any, serverNowMs?: number) => {
    if (!timerConf || !timerConf.timer_rodando || !timerConf.timer_anchor_server_ms || !serverNowMs) {
      return;
    }
    const localRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
    if (!localRodando) return;

    const nowMs = Date.now();
    const elapsedServerMs = Math.max(0, Number(serverNowMs) - Number(timerConf.timer_anchor_server_ms));
    const expectedClientAnchorMs = Math.round(nowMs - elapsedServerMs);
    const baseSec = Number(timerConf.timer_base_segundos ?? timerConf.timer_segundos) || 0;
    const elapsedSec = Math.floor(elapsedServerMs / 1000);
    const authSec = timerConf.timer_modo_regressivo
      ? Math.max(0, baseSec - elapsedSec)
      : baseSec + elapsedSec;

    const localAnchorMs = parseInt(localStorage.getItem('superestrategico_timer_anchor_ms') || '0', 10) || 0;
    const localSec = parseInt(localStorage.getItem('superestrategico_timer_segundos') || '0', 10) || 0;

    if (Math.abs(localAnchorMs - expectedClientAnchorMs) > 350 || localSec !== authSec) {
      const prevSyncingFlag = isSyncingFromCloud.current;
      isSyncingFromCloud.current = true;
      try {
        localStorage.setItem('superestrategico_timer_anchor_ms', expectedClientAnchorMs.toString());
        localStorage.setItem('superestrategico_timer_base_segundos', baseSec.toString());
        localStorage.setItem('superestrategico_timer_segundos', authSec.toString());
        localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', nowMs.toString());
        refreshLiveFocusSummaryFromStorage();
        window.dispatchEvent(new CustomEvent('superestrategico_remote_sync', { detail: { scope: 'timer' } }));
      } finally {
        isSyncingFromCloud.current = prevSyncingFlag;
      }
    }
  };

  // Aplica pacote autoritativo vindo do Hub Local (SSE ou GET /api/live-sync/state)
  const applyIncomingLiveSyncPacket = (
    packet: any,
    options?: { fromPolling?: boolean; allowSelf?: boolean }
  ) => {
    if (!packet || packet.type !== 'live_sync_update') return;

    if (packet.serverNowMs && Number.isFinite(packet.serverNowMs)) {
      serverTimeOffsetRef.current = Number(packet.serverNowMs) - Date.now();
    }

    // Se o servidor reiniciou (novo serverBootId), reseta o cursor de revisão local para aceitar imediatamente o estado autoritativo
    if (packet.serverBootId && lastServerBootIdRef.current && packet.serverBootId !== lastServerBootIdRef.current) {
      lastLiveSyncRevisionRef.current = 0;
      lastLiveSyncPacketUpdatedAtRef.current = 0;
    }
    if (packet.serverBootId) {
      lastServerBootIdRef.current = String(packet.serverBootId);
    }

    const incomingRev = Number(packet.revision) || 0;
    const incomingUpdatedAt = Number(packet.updatedAtMs) || 0;
    const isInitialPull = lastLiveSyncRevisionRef.current === 0;

    // Protege ações explícitas locais recentes contra sobrescrita por resposta de polling em voo
    if (options?.fromPolling && !isInitialPull && Date.now() - lastLocalActionMsRef.current < 1500) {
      return;
    }

    if (
      incomingRev > 0 &&
      incomingRev < lastLiveSyncRevisionRef.current &&
      incomingUpdatedAt <= lastLiveSyncPacketUpdatedAtRef.current
    ) {
      return;
    }

    // Se a revisão já foi aplicada (ex.: polling de 2s sem novas ações), mantém heartbeat do Hub e corrige eventual deriva (>350ms ou >=1s)
    if (
      incomingRev > 0 &&
      incomingRev === lastLiveSyncRevisionRef.current &&
      incomingUpdatedAt <= lastLiveSyncPacketUpdatedAtRef.current &&
      !isInitialPull
    ) {
      lastLiveSyncUpdateMsRef.current = Date.now();
      const localRodando = localStorage.getItem('superestrategico_timer_rodando') === 'true';
      if (localRodando && packet.configuracoes?.timer_rodando) {
        syncLocalTimerAnchorFromServer(packet.configuracoes, packet.serverNowMs);
      } else if (localRodando !== Boolean(packet.configuracoes?.timer_rodando) && !(options?.fromPolling && Date.now() - lastLocalActionMsRef.current < 1500)) {
        aplicarConfiguracoesLocais(packet.configuracoes, 'timer', packet.serverNowMs, true);
      }
      return;
    }

    if (!isInitialPull && !options?.allowSelf && packet.senderDeviceId === deviceIdRef.current) {
      lastLiveSyncRevisionRef.current = Math.max(lastLiveSyncRevisionRef.current, incomingRev);
      if (incomingUpdatedAt > lastLiveSyncPacketUpdatedAtRef.current) {
        lastLiveSyncPacketUpdatedAtRef.current = incomingUpdatedAt;
      }
      lastLiveSyncUpdateMsRef.current = Date.now();
      return;
    }

    if (incomingRev > 0) {
      lastLiveSyncRevisionRef.current = incomingRev;
    }
    if (incomingUpdatedAt > lastLiveSyncPacketUpdatedAtRef.current) {
      lastLiveSyncPacketUpdatedAtRef.current = incomingUpdatedAt;
    }
    lastLiveSyncUpdateMsRef.current = Date.now();

    isSyncingFromCloud.current = true;
    const activeUserId = userSessionRef.current?.user?.id || packet.userId || 'default';
    const effectiveScope = isInitialPull || options?.fromPolling ? 'full' : (packet.scope || 'full');

    // ACH-F10-02/03: Absorver tombstones de exclusão ANTES de mesclar histórico ou matérias
    if (Array.isArray(packet.deletedLogIds) && packet.deletedLogIds.length > 0) {
      absorverTombstonesRemotos(packet.deletedLogIds, activeUserId);
    }
    if (Array.isArray(packet.configuracoes?.deleted_log_ids) && packet.configuracoes.deleted_log_ids.length > 0) {
      absorverTombstonesRemotos(packet.configuracoes.deleted_log_ids, activeUserId);
    }

    let effectiveMaterias = materiasRef.current;
    if (effectiveScope !== 'gabarito' && effectiveScope !== 'timer') {
      if (packet.materias && Array.isArray(packet.materias) && packet.materias.length > 0) {
        const mergedIncomingMaterias = mesclarTopicosMateriasComLocal(packet.materias, materiasRef.current);
        effectiveMaterias = ajustarEMesclarMaterias(mergedIncomingMaterias);
        materiasRef.current = effectiveMaterias;
        setMaterias(effectiveMaterias);
        salvarMaterias(effectiveMaterias);
      }
      if (packet.historico && Array.isArray(packet.historico)) {
        const prevHist = historicoRef.current || [];
        const merged = mergeHistoricoLogs(
          prevHist,
          packet.historico,
          activeUserId,
          deletedLogIdsRef.current
        );
        historicoRef.current = merged;
        setHistorico(merged);
        salvarHistorico(merged);

        // Reconciliação determinística das matérias preservando conclusões manuais (exceto matérias afetadas por tombstones)
        const reconciled = reconciliarPreservandoManuais(effectiveMaterias, prevHist, merged, activeUserId);
        effectiveMaterias = reconciled;
        materiasRef.current = reconciled;
        setMaterias(reconciled);
        salvarMaterias(reconciled);
      }
      if (packet.simulados && Array.isArray(packet.simulados)) {
        const mergedSimulados = [...packet.simulados];
        const existingSimIds = new Set(mergedSimulados.map(s => s.id));
        (simuladosRef.current || []).forEach(s => {
          if (!existingSimIds.has(s.id)) {
            mergedSimulados.push(s);
          }
        });
        simuladosRef.current = mergedSimulados;
        setSimulados(mergedSimulados);
        salvarSimulados(mergedSimulados);
      }
      if (packet.revisoes && Array.isArray(packet.revisoes)) {
        const mergedRevisoes = mesclarRevisoes(packet.revisoes, revisoesRef.current || []);
        revisoesRef.current = mergedRevisoes;
        setRevisoes(mergedRevisoes);
        salvarRevisoes(mergedRevisoes);
      }
      if (packet.redacoes && Array.isArray(packet.redacoes)) {
        const mergedRedacoes = [...packet.redacoes];
        const existingIds = new Set(mergedRedacoes.map(r => r.id));
        (redacoesRef.current || []).forEach(r => {
          if (!existingIds.has(r.id)) {
            mergedRedacoes.push(r);
          }
        });
        redacoesRef.current = mergedRedacoes;
        setRedacoesHistorico(mergedRedacoes);
        try {
          localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mergedRedacoes.slice(0, 30)));
          window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
        } catch (e) {
          console.warn('Erro ao salvar redacoes:', e);
        }
      }
    }

    if (packet.configuracoes?.planejamento_semanal && typeof packet.configuracoes.planejamento_semanal === 'object') {
      localStorage.setItem('superestrategico_planejamento_semanal', JSON.stringify(packet.configuracoes.planejamento_semanal));
      window.dispatchEvent(new Event('superestrategico_planejamento_updated'));
    }

    // Sincronizar ciclo sempre passando por ajustarEMesclarCiclo para garantir todas as 17 disciplinas e tempos do cronograma
    if (packet.ciclo && packet.ciclo.itens) {
      if (
        effectiveScope === 'full' ||
        effectiveScope === 'ciclo' ||
        cicloRef.current?.itemAtualIndice !== packet.ciclo.itemAtualIndice ||
        (cicloRef.current?.itens?.length || 0) < effectiveMaterias.length
      ) {
        const sanitizedCiclo = ajustarEMesclarCiclo(
          packet.ciclo,
          effectiveMaterias,
          packet.configuracoes?.planejamento_semanal
        );
        cicloRef.current = sanitizedCiclo;
        setCiclo(sanitizedCiclo);
        salvarCiclo(sanitizedCiclo);
      }
    } else if ((cicloRef.current?.itens?.length || 0) < effectiveMaterias.length) {
      const repairedCiclo = ajustarEMesclarCiclo(
        cicloRef.current,
        effectiveMaterias,
        packet.configuracoes?.planejamento_semanal
      );
      cicloRef.current = repairedCiclo;
      setCiclo(repairedCiclo);
      salvarCiclo(repairedCiclo);
    }

    if (packet.configuracoes) {
      aplicarConfiguracoesLocais(
        packet.configuracoes,
        effectiveScope,
        packet.serverNowMs,
        isInitialPull || Boolean(options?.allowSelf)
      );
    }

    if (effectiveScope !== 'gabarito' && effectiveScope !== 'timer') {
      const prevRawTs = Number(localStorage.getItem('superestrategico_last_sync_time_raw') || 0) || 0;
      const syncTs = Math.max(prevRawTs, incomingUpdatedAt || Date.now());
      localStorage.setItem('superestrategico_last_sync_time_raw', String(syncTs));
    }

    setTimeout(() => {
      isSyncingFromCloud.current = false;
    }, 250);
  };

  const handleIncomingLiveSyncReset = (packet: any) => {
    if (!packet) return;
    const incomingRev = Number(packet.revision) || 0;
    if (incomingRev > 0) {
      lastLiveSyncRevisionRef.current = Math.max(lastLiveSyncRevisionRef.current, incomingRev);
    }
    // Se o reset se originou em outro dispositivo conectado, limpa o estado local para evitar ressurreição
    if (packet.senderDeviceId && packet.senderDeviceId !== deviceIdRef.current) {
      isSyncingFromCloud.current = true;
      const cleanMaterias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
      const cleanCiclo = JSON.parse(JSON.stringify(CICLO_PADRAO));
      setMaterias(cleanMaterias);
      setCiclo(cleanCiclo);
      setSimulados([]);
      setRevisoes([]);
      setHistorico([]);
      materiasRef.current = cleanMaterias;
      cicloRef.current = cleanCiclo;
      simuladosRef.current = [];
      revisoesRef.current = [];
      historicoRef.current = [];
      salvarMaterias(cleanMaterias);
      salvarCiclo(cleanCiclo);
      salvarSimulados([]);
      salvarRevisoes([]);
      salvarHistorico([]);
      syncedLogIds.current.clear();
      localStorage.removeItem('superestrategico_synced_log_ids');
      localStorage.setItem('superestrategico_edital_ciclos_fechados', '0');
      window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
        detail: { edital_ciclos_fechados: 0 }
      }));
      setTimeout(() => {
        isSyncingFromCloud.current = false;
      }, 500);
    }
  };

  const handleIncomingQConcursosIngested = (packet: any) => {
    if (!packet || !packet.questionId) return;
    console.log('[SSE] Questão do QConcursos recebida via Live Collector:', packet.questionId, packet.resultado);
    window.dispatchEvent(new CustomEvent('qconcursos_question_received', { detail: packet }));
  };

  // Busca estado autoritativo em memória no servidor (pull imediato no mount, foco e polling leve de 2s)
  const pullLiveSyncState = async (): Promise<boolean> => {
    try {
      const activeUserId = userSessionRef.current?.user?.id || 'default';
      const knownRevParam = lastLiveSyncRevisionRef.current > 0 ? `&knownRevision=${lastLiveSyncRevisionRef.current}` : '';
      const reqStartMs = Date.now();
      const res = await fetch(
        `/api/live-sync/state?userId=${encodeURIComponent(activeUserId)}&deviceId=${encodeURIComponent(deviceIdRef.current)}${knownRevParam}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return false;
      const data = await res.json();
      const rttMs = Math.max(0, Date.now() - reqStartMs);
      const oneWayMs = Math.round(rttMs / 2);
      const adjustedServerNowMs = data?.serverNowMs && Number.isFinite(data.serverNowMs)
        ? Number(data.serverNowMs) + oneWayMs
        : undefined;
      if (adjustedServerNowMs !== undefined) {
        serverTimeOffsetRef.current = adjustedServerNowMs - Date.now();
      }
      if (data?.serverBootId && lastServerBootIdRef.current && data.serverBootId !== lastServerBootIdRef.current) {
        lastLiveSyncRevisionRef.current = 0;
        lastLiveSyncPacketUpdatedAtRef.current = 0;
        lastServerBootIdRef.current = String(data.serverBootId);
        // Servidor reiniciou: refaz pull completo sem knownRevision
        return pullLiveSyncState();
      }
      if (data?.serverBootId) {
        lastServerBootIdRef.current = String(data.serverBootId);
      }
      if (data?.unchanged) {
        lastLiveSyncUpdateMsRef.current = Date.now();
        if (data.timer && Date.now() - lastLocalActionMsRef.current >= 1500) {
          syncLocalTimerAnchorFromServer(data.timer, adjustedServerNowMs);
        }
        return true;
      }
      if (data?.state) {
        applyIncomingLiveSyncPacket(data.state, { fromPolling: true });
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      hasCompletedInitialSyncRef.current = true;
    }
  };

  // Envia atualização instantânea (< 20ms) para outros dispositivos na mesma conta/rede via Hub Local
  const pushLiveSyncState = async (
    scope: 'gabarito' | 'timer' | 'ciclo' | 'full' = 'full',
    isExplicitUserAction = false
  ) => {
    if (!isExplicitUserAction && (isSyncingFromCloud.current || !hasCompletedInitialSyncRef.current)) {
      return null;
    }

    if (isExplicitUserAction) {
      lastLocalActionMsRef.current = Date.now();
    }

    const conf = buildLiveConfiguracoes();
    refreshLiveFocusSummaryFromStorage();
    const activeUserId = userSessionRef.current?.user?.id || 'default';

    const payload: any = {
      userId: activeUserId,
      senderDeviceId: deviceIdRef.current,
      scope,
      isExplicitUserAction,
      updatedAtMs: Date.now() + serverTimeOffsetRef.current,
      configuracoes: conf,
      ciclo: cicloRef.current
    };

    if (scope === 'full') {
      payload.materias = materiasRef.current;
      payload.historico = historicoRef.current;
      payload.simulados = simuladosRef.current;
      payload.revisoes = revisoesRef.current ?? [];
      payload.redacoes = redacoesRef.current ?? [];
      payload.deletedLogIds = Array.from(deletedLogIdsRef.current);
    }

    try {
      const reqStartMs = Date.now();
      const res = await fetch('/api/live-sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      const rttMs = Math.max(0, Date.now() - reqStartMs);
      const oneWayMs = Math.round(rttMs / 2);
      const adjustedServerNowMs = data?.serverNowMs && Number.isFinite(data.serverNowMs)
        ? Number(data.serverNowMs) + oneWayMs
        : undefined;
      if (adjustedServerNowMs !== undefined) {
        serverTimeOffsetRef.current = adjustedServerNowMs - Date.now();
      }
      if (data?.serverBootId) {
        if (lastServerBootIdRef.current && data.serverBootId !== lastServerBootIdRef.current) {
          lastLiveSyncRevisionRef.current = 0;
          lastLiveSyncPacketUpdatedAtRef.current = 0;
        }
        lastServerBootIdRef.current = String(data.serverBootId);
      }
      if (data?.revision) {
        lastLiveSyncRevisionRef.current = Math.max(lastLiveSyncRevisionRef.current, Number(data.revision));
      }
      lastLiveSyncUpdateMsRef.current = Date.now();
      if (data?.ignoredStaleMountPush && data?.state) {
        applyIncomingLiveSyncPacket(data.state, { allowSelf: true });
      } else if (scope === 'timer' && data?.state?.configuracoes?.timer_rodando) {
        // Alinha a âncora local do próprio remetente à âncora oficial do servidor (zero lag Desktop <-> PWA)
        syncLocalTimerAnchorFromServer(data.state.configuracoes, adjustedServerNowMs);
      }
      return data;
    } catch {
      return null;
    }
  };

  // Ação rápida de Play/Pause diretamente pela Barra Superior de Foco Sincronizado (quando em outras abas)
  const handleQuickToggleLiveTimerFromBar = () => {
    lastLocalActionMsRef.current = Date.now();
    const conf = buildLiveConfiguracoes();
    const nextRodando = !conf.timer_rodando;
    const nowMs = Date.now();
    const timeStr = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    localStorage.setItem('superestrategico_timer_rodando', nextRodando.toString());
    localStorage.setItem('superestrategico_timer_segundos', conf.timer_segundos.toString());
    localStorage.setItem('superestrategico_timer_base_segundos', conf.timer_segundos.toString());
    localStorage.setItem('superestrategico_timer_timestamp_ultimo_tick', nowMs.toString());

    if (nextRodando) {
      localStorage.setItem('superestrategico_timer_anchor_ms', nowMs.toString());
      if (!conf.timer_hora_inicio) {
        localStorage.setItem('superestrategico_timer_hora_inicio', timeStr);
      }
      if (!conf.timer_timestamp_inicio) {
        localStorage.setItem('superestrategico_timer_timestamp_inicio', nowMs.toString());
      }
      localStorage.removeItem('superestrategico_timer_hora_fim');
    } else {
      localStorage.removeItem('superestrategico_timer_anchor_ms');
      localStorage.setItem('superestrategico_timer_hora_fim', timeStr);
    }

    refreshLiveFocusSummaryFromStorage();
    window.dispatchEvent(new CustomEvent('superestrategico_remote_sync', { detail: { scope: 'timer' } }));
    pushLiveSyncState('timer', true);
    if (userSessionRef.current?.user?.id) {
      sendDadosToCloud(userSessionRef.current.user.id);
    }
  };

  // Listener PERMANENTE de eventos de sincronização em tempo real (NUNCA desregistrado por isSyncingFromCloud)
  useEffect(() => {
    const handleLivePushImmediate = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const scope = detail?.scope || 'full';
      const isExplicit = detail?.isExplicitUserAction !== undefined ? Boolean(detail.isExplicitUserAction) : true;
      pushLiveSyncState(scope, isExplicit);
    };

    const handleConfigUpdated = () => {
      refreshLiveFocusSummaryFromStorage();
      if (isSyncingFromCloud.current) return;
      pushLiveSyncState('full', true);
      if (userSessionRef.current?.user?.id) {
        sendDadosToCloud(userSessionRef.current.user.id);
      }
    };

    window.addEventListener('superestrategico_live_push', handleLivePushImmediate);
    window.addEventListener('superestrategico_config_updated', handleConfigUpdated);

    return () => {
      window.removeEventListener('superestrategico_live_push', handleLivePushImmediate);
      window.removeEventListener('superestrategico_config_updated', handleConfigUpdated);
    };
  }, []);

  // Sincronizar automaticamente com o Supabase quando o estado mudar localmente (debounced)
  useEffect(() => {
    if (!hasCompletedInitialSyncRef.current || isSyncingFromCloud.current) {
      return;
    }

    pushLiveSyncState('full', false);

    if (!userSession || !isSupabaseConfigured) return;

    const delayDebounceFn = setTimeout(() => {
      if (!isSyncingFromCloud.current) {
        sendDadosToCloud(userSession.user.id);
      }
    }, 1200);

    return () => {
      clearTimeout(delayDebounceFn);
    };
  }, [materias, ciclo, simulados, revisoes, historico, redacoesHistorico, userSession]);

  // Conexão em Tempo Real Multi-Dispositivo: Pull Inicial + Polling de 2s + SSE Local + Supabase Realtime + Visibility/Focus
  useEffect(() => {
    refreshLiveFocusSummaryFromStorage();

    // 1. Pull imediato do Hub Local ao montar ou trocar sessão
    pullLiveSyncState();

    // 2. Ticker local de 1s para manter a Barra de Foco ao Vivo atualizada quando fora da aba Ciclo
    const bgClock = setInterval(() => {
      refreshLiveFocusSummaryFromStorage();
    }, 1000);

    // 3. Polling leve de 2s para garantir sincronia mesmo se navegador mobile suspender SSE
    const pollInterval = setInterval(() => {
      pullLiveSyncState();
    }, 2000);

    // 4. Conexão SSE (Server-Sent Events) para sincronia instantânea (<50ms) entre MacBook e Smartphone
    const activeUserId = userSession?.user?.id || 'default';
    const sseUrl = `/api/live-sync/stream?userId=${encodeURIComponent(activeUserId)}&deviceId=${encodeURIComponent(deviceIdRef.current)}`;
    const eventSource = new EventSource(sseUrl);

    eventSource.onmessage = (event) => {
      try {
        const packet = JSON.parse(event.data);
        if (!packet) return;
        if (packet.serverNowMs && Number.isFinite(packet.serverNowMs)) {
          serverTimeOffsetRef.current = Number(packet.serverNowMs) - Date.now();
        }
        if (packet.type === 'connected') {
          if (packet.serverBootId) {
            if (lastServerBootIdRef.current && packet.serverBootId !== lastServerBootIdRef.current) {
              lastLiveSyncRevisionRef.current = 0;
              lastLiveSyncPacketUpdatedAtRef.current = 0;
              lastServerBootIdRef.current = String(packet.serverBootId);
              pullLiveSyncState();
            } else {
              lastServerBootIdRef.current = String(packet.serverBootId);
            }
          }
        } else if (packet.type === 'live_sync_update') {
          applyIncomingLiveSyncPacket(packet);
        } else if (packet.type === 'live_sync_reset') {
          handleIncomingLiveSyncReset(packet);
        } else if (packet.type === 'qconcursos_question_ingested') {
          handleIncomingQConcursosIngested(packet);
        }
      } catch {
        // Ignora pacotes malformados
      }
    };

    // 5. Assinatura Supabase Realtime na tabela user_data_sync (para sincronia mesmo fora da rede Wi-Fi local)
    let realtimeChannel: any = null;
    if (isSupabaseConfigured && userSession?.user?.id) {
      realtimeChannel = supabase
        .channel(`user_data_sync_realtime_${userSession.user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'user_data_sync',
            filter: `user_id=eq.${userSession.user.id}`
          },
          (payload: any) => {
            const newRow = payload?.new;
            if (!newRow) return;
            const senderDev = newRow.configuracoes?.sender_device_id;
            if (senderDev && senderDev === deviceIdRef.current) return;

            // Se já recebemos atualização recente via Hub Local nos últimos 15s, o Hub Local tem prioridade sobre o snapshot do Supabase
            if (Date.now() - lastLiveSyncUpdateMsRef.current < 15000) {
              return;
            }

            isSyncingFromCloud.current = true;
            if (Array.isArray(newRow.configuracoes?.deleted_log_ids) && newRow.configuracoes.deleted_log_ids.length > 0) {
              absorverTombstonesRemotos(newRow.configuracoes.deleted_log_ids, userSession.user.id);
            }
            if (newRow.planejamento_semanal && typeof newRow.planejamento_semanal === 'object') {
              localStorage.setItem('superestrategico_planejamento_semanal', JSON.stringify(newRow.planejamento_semanal));
              window.dispatchEvent(new Event('superestrategico_planejamento_updated'));
            }
            if (newRow.materias && Array.isArray(newRow.materias) && newRow.materias.length > 0) {
              const mergedMat = mesclarTopicosMateriasComLocal(newRow.materias, materiasRef.current);
              const upgradedMat = ajustarEMesclarMaterias(mergedMat);
              materiasRef.current = upgradedMat;
              setMaterias(upgradedMat);
              salvarMaterias(upgradedMat);
            }
            if (newRow.ciclo && newRow.ciclo.itens) {
              const upgradedCic = ajustarEMesclarCiclo(
                newRow.ciclo,
                materiasRef.current,
                newRow.planejamento_semanal || newRow.configuracoes?.planejamento_semanal
              );
              cicloRef.current = upgradedCic;
              setCiclo(upgradedCic);
              salvarCiclo(upgradedCic);
            }
            if (newRow.historico && Array.isArray(newRow.historico)) {
              const merged = mergeHistoricoLogs(
                historicoRef.current,
                newRow.historico,
                userSession.user.id,
                deletedLogIdsRef.current
              );
              historicoRef.current = merged;
              setHistorico(merged);
              salvarHistorico(merged);
            }
            if (newRow.simulados && Array.isArray(newRow.simulados)) {
              const mergedSimulados = [...newRow.simulados];
              const existingSimIds = new Set(mergedSimulados.map((s: any) => s.id));
              (simuladosRef.current || []).forEach(s => {
                if (!existingSimIds.has(s.id)) {
                  mergedSimulados.push(s);
                }
              });
              simuladosRef.current = mergedSimulados;
              setSimulados(mergedSimulados);
              salvarSimulados(mergedSimulados);
            }
            if (newRow.revisoes && Array.isArray(newRow.revisoes)) {
              const mergedRevisoes = mesclarRevisoes(newRow.revisoes, revisoesRef.current || []);
              revisoesRef.current = mergedRevisoes;
              setRevisoes(mergedRevisoes);
              salvarRevisoes(mergedRevisoes);
            }
            const remoteRedacoesRealtime = (newRow.redacoes && Array.isArray(newRow.redacoes) && newRow.redacoes.length > 0)
              ? newRow.redacoes
              : (newRow.configuracoes?.redacoes_backup && Array.isArray(newRow.configuracoes.redacoes_backup) ? newRow.configuracoes.redacoes_backup : newRow.redacoes);
            if (remoteRedacoesRealtime && Array.isArray(remoteRedacoesRealtime)) {
              const mergedRedacoes = [...remoteRedacoesRealtime];
              const existingIds = new Set(mergedRedacoes.map((r: any) => r.id));
              (redacoesRef.current || []).forEach(r => {
                if (!existingIds.has(r.id)) {
                  mergedRedacoes.push(r);
                }
              });
              redacoesRef.current = mergedRedacoes;
              setRedacoesHistorico(mergedRedacoes);
              try {
                localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mergedRedacoes.slice(0, 30)));
                window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
              } catch (e) {
                console.warn('Erro ao salvar redacoes:', e);
              }
            }
            if (newRow.configuracoes) {
              aplicarConfiguracoesLocais(newRow.configuracoes);
            }
            if (newRow.updated_at) {
              const ts = new Date(newRow.updated_at).getTime();
              if (!isNaN(ts)) localStorage.setItem('superestrategico_last_sync_time_raw', ts.toString());
            }
            setTimeout(() => {
              isSyncingFromCloud.current = false;
            }, 400);
          }
        )
        .subscribe();
    }

    // 6. Sincronizar ao ganhar foco ou desbloquear a tela do celular/MacBook
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        pullLiveSyncState().then(() => {
          if (userSessionRef.current?.user?.id && !isSyncingFromCloud.current) {
            syncDadosFromCloud(userSessionRef.current.user.id);
          }
        });
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // 7. Flush reativo imediato ao reconectar a rede (evento online)
    const handleOnline = () => {
      console.info('Conexão restabelecida (evento online). Executando flush reativo...');
      pullLiveSyncState().then(() => {
        if (userSessionRef.current?.user?.id && !isSyncingFromCloud.current) {
          syncDadosFromCloud(userSessionRef.current.user.id).then(() => {
            if (userSessionRef.current?.user?.id) {
              sendDadosToCloud(userSessionRef.current.user.id);
            }
          });
        }
      });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      clearInterval(bgClock);
      clearInterval(pollInterval);
      eventSource.close();
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [userSession?.user?.id]);

  // Função para enviar os dados atuais ao Supabase (serializada via single-flight lock)
  const sendDadosToCloud = async (userId?: string, explicitSession?: any): Promise<boolean> => {
    if (!isSupabaseConfigured) return false;

    if (isSendingToCloudRef.current) {
      pendingSendToCloudRef.current = { userId };
      return true;
    }
    isSendingToCloudRef.current = true;

    try {
      // 1. Obter e validar a sessão ativa antes de fazer qualquer chamada
      const session = (explicitSession && explicitSession.access_token && explicitSession.user?.id)
        ? explicitSession
        : await getValidSession();
      if (!session || !session.access_token || !session.user?.id) {
        console.warn('sendDadosToCloud cancelado: sessão não encontrada ou expirada no Supabase.');
        setSyncError({
          friendly: "Não foi possível validar a sessão com a nuvem. Suas alterações continuam salvas localmente.",
          technical: "Sessão inválida ou expirada."
        });
        return false;
      }

      let activeUserId = session.user.id;
      let client = getAuthenticatedClient(session.access_token);

      setIsSyncingCloud(true);
      setSyncError(null);

      const planejamentoSemanalRaw = localStorage.getItem('superestrategico_planejamento_semanal');
      const planejamentoSemanal = planejamentoSemanalRaw ? JSON.parse(planejamentoSemanalRaw) : null;

      const configuracoes = buildLiveConfiguracoes();

      // Sempre usar dados atuais das refs com fallback para valores padrão seguros (e garantir 17 disciplinas no ciclo)
      const currentMaterias = materiasRef.current && materiasRef.current.length > 0 ? materiasRef.current : carregarDadosIniciais().materias;
      const currentCiclo = ajustarEMesclarCiclo(cicloRef.current || carregarDadosIniciais().ciclo, currentMaterias, planejamentoSemanal);
      if ((cicloRef.current?.itens?.length || 0) < currentMaterias.length) {
        cicloRef.current = currentCiclo;
        setCiclo(currentCiclo);
        salvarCiclo(currentCiclo);
      }
      const currentSimulados = simuladosRef.current ?? [];
      const currentRevisoes = revisoesRef.current ?? [];
      const currentHistorico = historicoRef.current ?? [];
      const currentRedacoes = redacoesRef.current ?? [];
      
      const payload: Record<string, any> = {
        user_id: activeUserId,
        updated_at: new Date().toISOString(),
        materias: currentMaterias,
        ciclo: currentCiclo,
        simulados: currentSimulados,
        revisoes: currentRevisoes,
        historico: currentHistorico, // Mantém snapshot completo no user_data_sync
        planejamento_semanal: planejamentoSemanal,
        configuracoes: configuracoes ? { ...configuracoes } : {}
      };

      // Se a coluna 'redacoes' já foi identificada como ausente no schema do banco, salva o backup em configuracoes
      if (schemaMissingColumnsRef.current.has('redacoes')) {
        payload.configuracoes.redacoes_backup = currentRedacoes;
      } else {
        payload.redacoes = currentRedacoes;
      }

      // Outras eventuais colunas ausentes migradas preventivamente
      schemaMissingColumnsRef.current.forEach(col => {
        if (col !== 'redacoes' && payload[col] !== undefined) {
          payload.configuracoes[`${col}_backup`] = payload[col];
          delete payload[col];
        }
      });

      let { data: upsertData, error } = await client
        .from('user_data_sync')
        .upsert(payload, { onConflict: 'user_id' })
        .select('updated_at')
        .single();

      // Auto-recuperação resiliente contra PGRST204 (coluna ausente no schema cache do PostgREST)
      if (error && (error.code === 'PGRST204' || String(error.message).includes('in the schema cache'))) {
        const match = String(error.message).match(/Could not find the '([^']+)' column of 'user_data_sync'/i);
        const missingCol = match ? match[1] : (String(error.message).includes('redacoes') ? 'redacoes' : null);
        if (missingCol && payload[missingCol] !== undefined) {
          console.warn(`[Supabase Sync] Coluna '${missingCol}' ausente em user_data_sync (PGRST204). Aplicando fallback via configuracoes.${missingCol}_backup...`);
          markSchemaMissingColumn(missingCol);
          if (!payload.configuracoes) payload.configuracoes = {};
          payload.configuracoes[`${missingCol}_backup`] = payload[missingCol];
          delete payload[missingCol];

          const retry = await client
            .from('user_data_sync')
            .upsert(payload, { onConflict: 'user_id' })
            .select('updated_at')
            .single();
          error = retry.error;
          upsertData = retry.data;
        }
      }

      // Se a sessão expirou durante a requisição (erro 42501 RLS, PGRST301, 401, 403), tenta renovar o token via refreshSession e retenta
      if (isAuthOrRlsError(error)) {
        console.warn('Erro de RLS/Auth detectado no envio, tentando renovar sessão com refreshSession()...');
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshed?.session && refreshed.session.access_token && refreshed.session.user?.id) {
          setUserSession(refreshed.session);
          activeUserId = refreshed.session.user.id;
          client = getAuthenticatedClient(refreshed.session.access_token);
          const retry = await client
            .from('user_data_sync')
            .upsert({ ...payload, user_id: activeUserId }, { onConflict: 'user_id' })
            .select('updated_at')
            .single();
          error = retry.error;
          upsertData = retry.data;

          if (error && (error.code === 'PGRST204' || String(error.message).includes('in the schema cache'))) {
            const match = String(error.message).match(/Could not find the '([^']+)' column of 'user_data_sync'/i);
            const missingCol = match ? match[1] : (String(error.message).includes('redacoes') ? 'redacoes' : null);
            if (missingCol && payload[missingCol] !== undefined) {
              markSchemaMissingColumn(missingCol);
              if (!payload.configuracoes) payload.configuracoes = {};
              payload.configuracoes[`${missingCol}_backup`] = payload[missingCol];
              delete payload[missingCol];

              const retryPgrst = await client
                .from('user_data_sync')
                .upsert({ ...payload, user_id: activeUserId }, { onConflict: 'user_id' })
                .select('updated_at')
                .single();
              error = retryPgrst.error;
              upsertData = retryPgrst.data;
            }
          }
        } else {
          console.warn('Token expirado não pôde ser renovado na nuvem.');
          setSyncError({
            friendly: "Não foi possível sincronizar na nuvem no momento. Suas alterações continuam salvas localmente.",
            technical: `Erro de renovação de sessão: ${refreshErr?.message || 'Token inválido'}`
          });
          return false;
        }
      }

      // Se o erro de RLS/Auth persistir mesmo após o retry
      if (isAuthOrRlsError(error)) {
        console.warn('Erro de RLS/Auth persistiu após tentativa de renovação.');
        setSyncError({
          friendly: "Erro de autenticação ou permissão na nuvem. Faça login novamente para sincronizar (suas alterações continuam salvas localmente).",
          technical: `Erro de RLS/Auth: ${error?.message || '42501'}`
        });
        return false;
      }

      if (error) {
        console.warn('Aviso: envio de dados para a nuvem não concluído:', error);
        setSyncError(getFriendlySyncErrorMessage(error));
        return false;
      }

      // ACH-F10-01: Purga física na tabela relacional historico_logs de todos os registros excluídos (tombstones)
      if (deletedLogIdsRef.current.size > 0) {
        const deletedIdsList: string[] = Array.from(deletedLogIdsRef.current);
        const candidateDbIds = Array.from(
          new Set(
            deletedIdsList.flatMap((id: string) => {
              const clean = extractCleanLogId(id, activeUserId);
              return [id, clean, clean ? `${activeUserId}_${clean}` : ''].filter(Boolean);
            })
          )
        ).slice(-500);
        if (candidateDbIds.length > 0) {
          const { error: delLogsErr } = await client
            .from('historico_logs')
            .delete()
            .eq('user_id', activeUserId)
            .in('id', candidateDbIds);
          if (delLogsErr) {
            console.warn('Aviso ao purgar logs excluídos de historico_logs:', delLogsErr);
          }
        }
      }

      // Sincronizar novos logs locais com a tabela historico_logs (delta sync)
      // Prefixar IDs com activeUserId para evitar conflito RLS 42501 entre usuários
      const unsyncedLogs = currentHistorico.filter(log => {
        if (!log || !log.id || typeof log.id !== 'string') return false;
        const cleanId = log.id.startsWith(`${activeUserId}_`) ? log.id.slice(activeUserId.length + 1) : log.id;
        const scopedId = `${activeUserId}_${cleanId}`;
        return !syncedLogIds.current.has(cleanId) && !syncedLogIds.current.has(scopedId) && !syncedLogIds.current.has(log.id);
      });

      if (unsyncedLogs.length > 0) {
        const logsPayload = unsyncedLogs.map(p => {
          const cleanId = p.id.startsWith(`${activeUserId}_`) ? p.id.slice(activeUserId.length + 1) : p.id;
          const scopedId = `${activeUserId}_${cleanId}`;
          return {
            id: scopedId,
            user_id: activeUserId,
            materia_id: p.materiaId,
            aula_id: p.aulaId || null,
            duracao_minutos: Math.max(0, Math.round(Number(p.duracaoMinutos) || 0)),
            questoes_resolvidas: Math.max(0, Math.round(Number(p.questoesResolvidas) || 0)),
            questoes_acertadas: Math.max(0, Math.round(Number(p.questoesAcertadas) || 0)),
            questoes_erradas: Math.max(0, Math.round(Number(p.questoesErradas) || 0)),
            tipo: p.tipo,
            comentarios: p.comentarios || null,
            data: p.data
          };
        });

        let { error: logsError } = await client
          .from('historico_logs')
          .upsert(logsPayload, { onConflict: 'id' });

        if (logsError && isAuthOrRlsError(logsError)) {
          console.warn('Erro de RLS/Auth ao sincronizar historico_logs, tentando renovar sessão...');
          const { data: refreshedLogs, error: refreshLogsErr } = await supabase.auth.refreshSession();
          if (!refreshLogsErr && refreshedLogs?.session?.access_token && refreshedLogs?.session?.user?.id) {
            setUserSession(refreshedLogs.session);
            activeUserId = refreshedLogs.session.user.id;
            client = getAuthenticatedClient(refreshedLogs.session.access_token);
            const retryLogs = await client
              .from('historico_logs')
              .upsert(logsPayload.map(lp => ({ ...lp, user_id: activeUserId })), { onConflict: 'id' });
            logsError = retryLogs.error;
          } else {
            console.warn('Erro de RLS/Auth ao sincronizar historico_logs não pôde ser renovado.');
            setSyncError({
              friendly: "Não foi possível sincronizar histórico de estudos na nuvem. Alterações salvas localmente.",
              technical: `Erro de renovação de sessão: ${refreshLogsErr?.message || 'Token inválido'}`
            });
            return false;
          }
        }

        if (logsError) {
          console.warn('Aviso ao sincronizar historico_logs com a nuvem:', logsError);
          setSyncError(getFriendlySyncErrorMessage(logsError));
          return false;
        } else {
          // Adicionar os IDs dos logs enviados com sucesso ao set de sincronizados
          unsyncedLogs.forEach(log => {
            const cleanId = log.id.startsWith(`${activeUserId}_`) ? log.id.slice(activeUserId.length + 1) : log.id;
            const scopedId = `${activeUserId}_${cleanId}`;
            syncedLogIds.current.add(cleanId);
            syncedLogIds.current.add(scopedId);
            syncedLogIds.current.add(log.id);
          });
          persistSyncedLogIds(syncedLogIds.current);
        }
      }

      // Sincronizar qualquer redação pendente na fila para o Supabase
      sincronizarRedacoesPendentes().catch(err => {
        console.warn('Aviso ao sincronizar redações pendentes em sendDadosToCloud:', err);
      });

      // Gravar timestamp exato retornado pelo Supabase no banco (elimina falsos deltas por clock skew)
      const serverTimeMs = upsertData?.updated_at
        ? new Date(upsertData.updated_at).getTime()
        : Date.now();

      localStorage.setItem('superestrategico_last_sync_time_raw', serverTimeMs.toString());
      
      const nowStr = new Date(serverTimeMs).toLocaleString('pt-BR');
      setLastSyncCloudTime(nowStr);
      localStorage.setItem('superestrategico_last_sync_cloud_time', nowStr);
      window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));

      // Disparar toast de sucesso
      if (syncSuccessTimeoutRef.current) {
        clearTimeout(syncSuccessTimeoutRef.current);
      }
      setShowSyncSuccessToast(true);
      syncSuccessTimeoutRef.current = setTimeout(() => {
        setShowSyncSuccessToast(false);
      }, 2500);

      return true;
    } catch (err: any) {
      console.warn('Aviso ao enviar dados para o Supabase:', err);
      setSyncError(getFriendlySyncErrorMessage(err));
      return false;
    } finally {
      setIsSyncingCloud(false);
      isSendingToCloudRef.current = false;
      const pending = pendingSendToCloudRef.current;
      if (pending) {
        pendingSendToCloudRef.current = null;
        setTimeout(() => {
          sendDadosToCloud(pending.userId);
        }, 300);
      }
    }
  };

  // Função para carregar e sincronizar dados da nuvem do Supabase
  const syncDadosFromCloud = async (userId: string, force = false, explicitSession?: any): Promise<boolean> => {
    if (!isSupabaseConfigured) return false;
    if (isSyncingFromCloud.current && !force) return false;
    isSyncingFromCloud.current = true;

    try {
      setIsSyncingCloud(true);
      setSyncError(null);

      // 1. Garantir que uma sessão autenticada válida existe antes de consultar
      const session = (explicitSession && explicitSession.access_token && explicitSession.user?.id)
        ? explicitSession
        : await getValidSession();
      if (!session || !session.access_token || !session.user?.id) {
        console.warn('syncDadosFromCloud cancelado: sessão não encontrada ou expirada no Supabase.');
        setSyncError({
          friendly: "Não foi possível validar a sessão com a nuvem. Operando com dados locais.",
          technical: "Sessão inválida ou expirada."
        });
        return false;
      }

      let activeUserId = session.user.id;
      let client = getAuthenticatedClient(session.access_token);
      
      // Buscar dados de configurações do usuário
      let { data, error } = await client
        .from('user_data_sync')
        .select('*')
        .eq('user_id', activeUserId)
        .single();

      // Se houver erro de autenticação ou RLS, tenta renovar sessão uma vez
      if (isAuthOrRlsError(error)) {
        console.warn('syncDadosFromCloud: erro de RLS/autenticação ao carregar dados, tentando renovar sessão...');
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshed?.session && refreshed.session.access_token && refreshed.session.user?.id) {
          setUserSession(refreshed.session);
          activeUserId = refreshed.session.user.id;
          client = getAuthenticatedClient(refreshed.session.access_token);
          const retry = await client
            .from('user_data_sync')
            .select('*')
            .eq('user_id', activeUserId)
            .single();
          data = retry.data;
          error = retry.error;
        } else {
          console.warn('syncDadosFromCloud: sessão expirada não pôde ser renovada.');
          setSyncError({
            friendly: "Não foi possível atualizar dados da nuvem no momento. Operando com dados locais.",
            technical: `Erro de renovação de sessão: ${refreshErr?.message || 'Token inválido'}`
          });
          return false;
        }
      }

      // Se ainda for erro de RLS ou autenticação após retry, aborta notificando o usuário
      if (isAuthOrRlsError(error)) {
        console.warn('syncDadosFromCloud: erro de RLS/autenticação persistiu ao carregar dados:', error);
        setSyncError({
          friendly: "Erro de permissão ao sincronizar com a nuvem. Operando com dados locais.",
          technical: `Erro de RLS/Auth: ${error?.message || '42501'}`
        });
        return false;
      }

      // PGRST116: Registro não encontrado na nuvem
      // Se ainda não há registro no Supabase, confirma sessão antes de semear a nuvem
      if (error && error.code === 'PGRST116') {
        console.info('Usuário sem registro no Supabase (PGRST116). Semeando dados iniciais para a nuvem...');
        return await sendDadosToCloud(activeUserId, session);
      }

      if (error) {
        throw error;
      }

      // Buscar logs de histórico normalizados ordenados por data decrescente
      let { data: dbLogs, error: logsError } = await client
        .from('historico_logs')
        .select('*')
        .eq('user_id', activeUserId)
        .order('data', { ascending: false });

      if (logsError && isAuthOrRlsError(logsError)) {
        console.warn('syncDadosFromCloud: erro de RLS/autenticação ao carregar historico_logs, tentando renovar sessão...');
        const { data: refreshedLogs, error: refreshLogsErr } = await supabase.auth.refreshSession();
        if (!refreshLogsErr && refreshedLogs?.session && refreshedLogs.session.access_token && refreshedLogs.session.user?.id) {
          setUserSession(refreshedLogs.session);
          activeUserId = refreshedLogs.session.user.id;
          client = getAuthenticatedClient(refreshedLogs.session.access_token);
          const retryLogs = await client
            .from('historico_logs')
            .select('*')
            .eq('user_id', activeUserId)
            .order('data', { ascending: false });
          dbLogs = retryLogs.data;
          logsError = retryLogs.error;
        }
      }

      if (logsError) {
        console.warn('syncDadosFromCloud: aviso ao buscar historico_logs:', logsError);
        if (isAuthOrRlsError(logsError)) {
          setSyncError(getFriendlySyncErrorMessage(logsError));
          return false;
        }
      }

      // ACH-F10-02: Absorver tombstones de exclusão salvos em data.configuracoes ANTES de processar logs da tabela historico_logs
      if (Array.isArray(data?.configuracoes?.deleted_log_ids) && data.configuracoes.deleted_log_ids.length > 0) {
        absorverTombstonesRemotos(data.configuracoes.deleted_log_ids, activeUserId);
      }

      // Mapear logs do banco para formato local com mapeamento correto de colunas snake_case (filtrando tombstones e chaves undefined!)
      let mappedLogs: LogSessao[] = mergeHistoricoLogs(
        [],
        (dbLogs || []).map(p => cleanUndefinedKeys({
          id: p.id,
          data: p.data,
          materiaId: p.materia_id,
          aulaId: p.aula_id || '',
          duracaoMinutos: p.duracao_minutos ?? p.duracaoMinutos ?? 0,
          questoesResolvidas: p.questoes_resolvidas ?? p.questoesResolvidas ?? 0,
          questoesAcertadas: p.questoes_acertadas ?? p.questoesAcertadas ?? 0,
          questoesErradas: p.questoes_erradas ?? p.questoesErradas ?? 0,
          tipo: p.tipo as any,
          comentarios: p.comentarios || undefined,
          paginaParou: p.pagina_parou ?? p.paginaParou ?? undefined,
          paginasTotais: p.paginas_totais ?? p.paginasTotais ?? undefined,
          progressoPercentual: p.progresso_percentual ?? p.progressoPercentual ?? undefined,
          concluido: p.concluido ?? undefined,
          topicosQuestoes: p.topicosQuestoes ?? p.topicos_questoes ?? undefined,
          updatedAt: p.updatedAt ?? p.updated_at ?? undefined
        })),
        activeUserId,
        deletedLogIdsRef.current
      );

      // ACH-33 & AUD-N05: Superação do limite de 1.000 logs preservando integralmente metadados (progresso, páginas, QC, SuperFlash, tópico)
      if (data?.historico && Array.isArray(data.historico) && data.historico.length > 0) {
        const snapshotLogs: LogSessao[] = (data.historico as any[]).map(p => cleanUndefinedKeys({
          ...p,
          id: p.id || `${activeUserId}_log_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          data: p.data || new Date().toISOString(),
          materiaId: p.materiaId || p.materia_id || '',
          aulaId: p.aulaId || p.aula_id || '',
          duracaoMinutos: p.duracaoMinutos ?? p.duracao_minutos ?? 0,
          questoesResolvidas: p.questoesResolvidas ?? p.questoes_resolvidas ?? 0,
          questoesAcertadas: p.questoesAcertadas ?? p.questoes_acertadas ?? 0,
          questoesErradas: p.questoesErradas ?? p.questoes_erradas ?? 0,
          tipo: p.tipo || 'Teoria (PDF)',
          comentarios: p.comentarios || undefined,
          paginaParou: p.paginaParou ?? p.pagina_parou ?? undefined,
          paginasTotais: p.paginasTotais ?? p.paginas_totais ?? undefined,
          progressoPercentual: p.progressoPercentual ?? p.progresso_percentual ?? undefined,
          concluido: p.concluido ?? undefined,
          topicosQuestoes: p.topicosQuestoes ?? p.topicos_questoes ?? undefined,
          updatedAt: p.updatedAt ?? p.updated_at ?? undefined
        }));
        mappedLogs = mergeHistoricoLogs(snapshotLogs, mappedLogs, activeUserId, deletedLogIdsRef.current);
      }

      // Registrar todos os logs vindos da nuvem em syncedLogIds para nunca duplicar
      mappedLogs.forEach(l => {
        if (!l || !l.id || typeof l.id !== 'string') return;
        const cleanId = l.id.startsWith(`${activeUserId}_`) ? l.id.slice(activeUserId.length + 1) : l.id;
        const scopedId = `${activeUserId}_${cleanId}`;
        syncedLogIds.current.add(cleanId);
        syncedLogIds.current.add(scopedId);
        syncedLogIds.current.add(l.id);
      });
      persistSyncedLogIds(syncedLogIds.current);

      // Mesclagem segura: mantém todos os logs locais offline e da nuvem
      let effectiveLogs = mappedLogs;

      if (data) {
        if (data.planejamento_semanal && typeof data.planejamento_semanal === 'object') {
          localStorage.setItem('superestrategico_planejamento_semanal', JSON.stringify(data.planejamento_semanal));
          window.dispatchEvent(new Event('superestrategico_planejamento_updated'));
        }

        // Obter timestamps de modificação para saber qual fonte é mais recente
        const cloudTime = !isNaN(new Date(data.updated_at).getTime()) ? new Date(data.updated_at).getTime() : 0;
        const localTimeStr = localStorage.getItem('superestrategico_last_sync_time_raw');
        const localTime = localTimeStr ? parseInt(localTimeStr, 10) : 0;

        const isCloudEmpty = !data.materias || !Array.isArray(data.materias) || data.materias.length === 0;

        if (isCloudEmpty) {
          // Escudo de Nuvem Vazia: A nuvem não possui matérias cadastradas.
          // Não sobrescreve os dados locais e inicializa a nuvem com os dados locais atuais.
          console.info('Escudo de Nuvem Vazia acionado: Nuvem sem matérias. Inicializando nuvem com dados locais...');
          effectiveLogs = mergeHistoricoLogs(historicoRef.current, mappedLogs, activeUserId, deletedLogIdsRef.current);
          historicoRef.current = effectiveLogs;
          setHistorico(effectiveLogs);
          salvarHistorico(effectiveLogs);
          return await sendDadosToCloud(activeUserId);
        } else if (localTime === 0 || (cloudTime > localTime && !force)) {
          // Nuvem possui dados mais recentes OU browser é novo/limpo (localTime === 0):
          // Baixa os dados da nuvem mesclando com logs locais sem perda (SYNC-01)
          effectiveLogs = mergeHistoricoLogs(historicoRef.current, mappedLogs, activeUserId, deletedLogIdsRef.current);
          historicoRef.current = effectiveLogs;
          setHistorico(effectiveLogs);
          salvarHistorico(effectiveLogs);

          let upgradedMaterias = materiasRef.current;
          if (data.materias && Array.isArray(data.materias) && data.materias.length > 0) {
            const mergedMat = mesclarTopicosMateriasComLocal(data.materias, materiasRef.current);
            upgradedMaterias = ajustarEMesclarMaterias(mergedMat);
            materiasRef.current = upgradedMaterias;
            setMaterias(upgradedMaterias);
            salvarMaterias(upgradedMaterias);
          }

          const hasRecentLiveHubState =
            lastLiveSyncRevisionRef.current > 0 ||
            Date.now() - lastLiveSyncUpdateMsRef.current < 60000 ||
            localStorage.getItem('superestrategico_timer_rodando') === 'true';

          const currentCicloBroken = (cicloRef.current?.itens?.length || 0) < upgradedMaterias.length;
          if ((!hasRecentLiveHubState || currentCicloBroken) && data.ciclo && data.ciclo.itens) {
            const upgradedCiclo = ajustarEMesclarCiclo(data.ciclo, upgradedMaterias, data.planejamento_semanal);
            cicloRef.current = upgradedCiclo;
            setCiclo(upgradedCiclo);
            salvarCiclo(upgradedCiclo);
          } else if (currentCicloBroken) {
            const upgradedCiclo = ajustarEMesclarCiclo(cicloRef.current, upgradedMaterias, data.planejamento_semanal);
            cicloRef.current = upgradedCiclo;
            setCiclo(upgradedCiclo);
            salvarCiclo(upgradedCiclo);
          }

          if (data.simulados && Array.isArray(data.simulados)) {
            const mergedSimulados = [...data.simulados];
            const existingSimIds = new Set(mergedSimulados.map(s => s.id));
            (simuladosRef.current || []).forEach(s => {
              if (!existingSimIds.has(s.id)) {
                mergedSimulados.push(s);
              }
            });
            simuladosRef.current = mergedSimulados;
            setSimulados(mergedSimulados);
            salvarSimulados(mergedSimulados);
          }

          if (data.revisoes && Array.isArray(data.revisoes)) {
            const mergedRevisoes = mesclarRevisoes(data.revisoes, revisoesRef.current || []);
            revisoesRef.current = mergedRevisoes;
            setRevisoes(mergedRevisoes);
            salvarRevisoes(mergedRevisoes);
          }

          const remoteRedacoes = (data.redacoes && Array.isArray(data.redacoes) && data.redacoes.length > 0)
            ? data.redacoes
            : (data.configuracoes?.redacoes_backup && Array.isArray(data.configuracoes.redacoes_backup) ? data.configuracoes.redacoes_backup : (data.redacoes || []));

          if (remoteRedacoes && Array.isArray(remoteRedacoes) && remoteRedacoes.length > 0) {
            const mergedRedacoes = [...remoteRedacoes];
            const existingIds = new Set(mergedRedacoes.map(r => r.id));
            (redacoesRef.current || []).forEach(r => {
              if (!existingIds.has(r.id)) {
                mergedRedacoes.push(r);
              }
            });
            redacoesRef.current = mergedRedacoes;
            setRedacoesHistorico(mergedRedacoes);
            try {
              localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mergedRedacoes.slice(0, 30)));
              window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
            } catch (e) {
              console.warn('Erro ao salvar redacoes:', e);
            }
          }

          if (!hasRecentLiveHubState && data.configuracoes) {
            aplicarConfiguracoesLocais(data.configuracoes);
          }

          // Gravar AMBOS os timestamps no storage
          localStorage.setItem('superestrategico_last_sync_time_raw', cloudTime.toString());
          const nowStr = new Date(cloudTime).toLocaleString('pt-BR');
          setLastSyncCloudTime(nowStr);
          localStorage.setItem('superestrategico_last_sync_cloud_time', nowStr);
          window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));

          // Se após mesclagem houver logs locais pendentes de envio ao historico_logs, envia delta
          const hasUnsyncedLogs = effectiveLogs.some(l => {
            if (!l || !l.id || typeof l.id !== 'string') return false;
            const cleanId = l.id.startsWith(`${activeUserId}_`) ? l.id.slice(activeUserId.length + 1) : l.id;
            const scopedId = `${activeUserId}_${cleanId}`;
            return !syncedLogIds.current.has(cleanId) && !syncedLogIds.current.has(scopedId) && !syncedLogIds.current.has(l.id);
          });

          if (hasUnsyncedLogs) {
            return await sendDadosToCloud(activeUserId);
          } else {
            // Disparar toast de sucesso
            if (syncSuccessTimeoutRef.current) {
              clearTimeout(syncSuccessTimeoutRef.current);
            }
            setShowSyncSuccessToast(true);
            syncSuccessTimeoutRef.current = setTimeout(() => {
              setShowSyncSuccessToast(false);
            }, 2500);
            return true;
          }
        } else if (localTime > cloudTime || force) {
          // Browser possui alterações mais recentes OU usuário forçou sincronização:
          // Garante que o ciclo local tenha todas as 17 matérias antes de enviar
          if ((cicloRef.current?.itens?.length || 0) < materiasRef.current.length) {
            const repaired = ajustarEMesclarCiclo(cicloRef.current || data.ciclo, materiasRef.current, data.planejamento_semanal);
            cicloRef.current = repaired;
            setCiclo(repaired);
            salvarCiclo(repaired);
          }
          if (data.simulados && Array.isArray(data.simulados)) {
            const mergedSimulados = [...data.simulados];
            const existingSimIds = new Set(mergedSimulados.map(s => s.id));
            (simuladosRef.current || []).forEach(s => {
              if (!existingSimIds.has(s.id)) {
                mergedSimulados.push(s);
              }
            });
            simuladosRef.current = mergedSimulados;
            setSimulados(mergedSimulados);
            salvarSimulados(mergedSimulados);
          }
          if (data.revisoes && Array.isArray(data.revisoes)) {
            const mergedRevisoes = mesclarRevisoes(data.revisoes, revisoesRef.current || []);
            revisoesRef.current = mergedRevisoes;
            setRevisoes(mergedRevisoes);
            salvarRevisoes(mergedRevisoes);
          }
          const remoteRedacoes = (data.redacoes && Array.isArray(data.redacoes) && data.redacoes.length > 0)
            ? data.redacoes
            : (data.configuracoes?.redacoes_backup && Array.isArray(data.configuracoes.redacoes_backup) ? data.configuracoes.redacoes_backup : (data.redacoes || []));

          if (remoteRedacoes && Array.isArray(remoteRedacoes) && remoteRedacoes.length > 0) {
            const mergedRedacoes = [...remoteRedacoes];
            const existingIds = new Set(mergedRedacoes.map(r => r.id));
            (redacoesRef.current || []).forEach(r => {
              if (!existingIds.has(r.id)) {
                mergedRedacoes.push(r);
              }
            });
            redacoesRef.current = mergedRedacoes;
            setRedacoesHistorico(mergedRedacoes);
            try {
              localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mergedRedacoes.slice(0, 30)));
              window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
            } catch (e) {
              console.warn('Erro ao salvar redacoes:', e);
            }
          }
          // Faz merge do histórico e upload dos dados para a nuvem
          effectiveLogs = mergeHistoricoLogs(historicoRef.current, mappedLogs, activeUserId, deletedLogIdsRef.current);
          historicoRef.current = effectiveLogs;
          setHistorico(effectiveLogs);
          salvarHistorico(effectiveLogs);
          return await sendDadosToCloud(activeUserId);
        } else {
          // cloudTime === localTime: timestamps idênticos
          if ((cicloRef.current?.itens?.length || 0) < materiasRef.current.length) {
            const repaired = ajustarEMesclarCiclo(cicloRef.current || data.ciclo, materiasRef.current, data.planejamento_semanal);
            cicloRef.current = repaired;
            setCiclo(repaired);
            salvarCiclo(repaired);
          }
          if (data.simulados && Array.isArray(data.simulados)) {
            const mergedSimulados = [...data.simulados];
            const existingSimIds = new Set(mergedSimulados.map(s => s.id));
            (simuladosRef.current || []).forEach(s => {
              if (!existingSimIds.has(s.id)) {
                mergedSimulados.push(s);
              }
            });
            simuladosRef.current = mergedSimulados;
            setSimulados(mergedSimulados);
            salvarSimulados(mergedSimulados);
          }
          if (data.revisoes && Array.isArray(data.revisoes)) {
            const mergedRevisoes = mesclarRevisoes(data.revisoes, revisoesRef.current || []);
            revisoesRef.current = mergedRevisoes;
            setRevisoes(mergedRevisoes);
            salvarRevisoes(mergedRevisoes);
          }
          const remoteRedacoes = (data.redacoes && Array.isArray(data.redacoes) && data.redacoes.length > 0)
            ? data.redacoes
            : (data.configuracoes?.redacoes_backup && Array.isArray(data.configuracoes.redacoes_backup) ? data.configuracoes.redacoes_backup : (data.redacoes || []));

          if (remoteRedacoes && Array.isArray(remoteRedacoes) && remoteRedacoes.length > 0) {
            const mergedRedacoes = [...remoteRedacoes];
            const existingIds = new Set(mergedRedacoes.map(r => r.id));
            (redacoesRef.current || []).forEach(r => {
              if (!existingIds.has(r.id)) {
                mergedRedacoes.push(r);
              }
            });
            redacoesRef.current = mergedRedacoes;
            setRedacoesHistorico(mergedRedacoes);
            try {
              localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mergedRedacoes.slice(0, 30)));
              window.dispatchEvent(new Event('superestrategico_redacoes_updated'));
            } catch (e) {
              console.warn('Erro ao salvar redacoes:', e);
            }
          }
          if (Array.isArray(data.historico) && data.historico.length === 0 && mappedLogs.length === 0) {
            effectiveLogs = [];
            historicoRef.current = [];
            setHistorico([]);
            salvarHistorico([]);
          } else {
            effectiveLogs = mergeHistoricoLogs(historicoRef.current, mappedLogs, activeUserId, deletedLogIdsRef.current);
            historicoRef.current = effectiveLogs;
            setHistorico(effectiveLogs);
            salvarHistorico(effectiveLogs);
          }

          const hasUnsyncedLogs = effectiveLogs.some(l => {
            if (!l || !l.id || typeof l.id !== 'string') return false;
            const cleanId = l.id.startsWith(`${activeUserId}_`) ? l.id.slice(activeUserId.length + 1) : l.id;
            const scopedId = `${activeUserId}_${cleanId}`;
            return !syncedLogIds.current.has(cleanId) && !syncedLogIds.current.has(scopedId) && !syncedLogIds.current.has(l.id);
          });

          if (hasUnsyncedLogs) {
            return await sendDadosToCloud(activeUserId);
          } else {
            localStorage.setItem('superestrategico_last_sync_time_raw', cloudTime.toString());
            const nowStr = new Date(cloudTime).toLocaleString('pt-BR');
            setLastSyncCloudTime(nowStr);
            localStorage.setItem('superestrategico_last_sync_cloud_time', nowStr);
            window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));

            // Disparar toast de sucesso
            if (syncSuccessTimeoutRef.current) {
              clearTimeout(syncSuccessTimeoutRef.current);
            }
            setShowSyncSuccessToast(true);
            syncSuccessTimeoutRef.current = setTimeout(() => {
              setShowSyncSuccessToast(false);
            }, 2500);
            return true;
          }
        }
      } else {
        // Se data não existe mas não retornou erro PGRST116, envia dados locais
        return await sendDadosToCloud(activeUserId);
      }
    } catch (err: any) {
      console.warn('Aviso ao sincronizar dados da nuvem Supabase:', err);
      setSyncError(getFriendlySyncErrorMessage(err));
      return false;
    } finally {
      setIsSyncingCloud(false);
      setTimeout(() => {
        isSyncingFromCloud.current = false;
      }, 500);
    }
  };

  // Função unificada e inteligente para o botão "Forçar Sincronismo na Nuvem"
  const handleForcarSincronismoCloud = async (): Promise<boolean> => {
    if (!isSupabaseConfigured) return false;

    const session = await getValidSession();
    if (!session || !session.access_token || !session.user?.id) {
      setShowAuthModal(true);
      return false;
    }

    try {
      setIsSyncingCloud(true);
      return await syncDadosFromCloud(session.user.id, true);
    } catch (err: any) {
      console.warn('Erro ao forçar sincronização com a nuvem:', err);
      setSyncError(getFriendlySyncErrorMessage(err));
      return false;
    } finally {
      setIsSyncingCloud(false);
      isSendingToCloudRef.current = false;
      const pending = pendingSendToCloudRef.current;
      if (pending) {
        pendingSendToCloudRef.current = null;
        setTimeout(() => {
          sendDadosToCloud(pending.userId);
        }, 300);
      }
    }
  };

  const handleLogout = async () => {
    if (!isSupabaseConfigured) return;
    setShowAuthModal(false);
    await supabase.auth.signOut();
    setUserSession(null);
    setUserProfile(null);
    setSyncError(null);
    localStorage.removeItem('superestrategico_last_sync_cloud_time');
    localStorage.removeItem('superestrategico_last_sync_time_raw');
    setLastSyncCloudTime('');
    window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));
    syncedLogIds.current.clear();
    localStorage.removeItem('superestrategico_synced_log_ids');
    isSyncingFromCloud.current = false;
    
    // Restaura o estado para os dados locais do localStorage
    const dados = carregarDadosIniciais();
    setMaterias(dados.materias);
    setCiclo(dados.ciclo);
    setSimulados(dados.simulados);
    setRevisoes(dados.revisoes);
    setHistorico(dados.historico);
  };

  // Helper de conversão entre pathname da URL e identificador de aba
  const getAbaInfoFromPath = (pathname: string): { 
    aba: 'painel' | 'ciclo' | 'planejamento' | 'edital' | 'revisoes' | 'simulados' | 'coach' | 'dados' | 'admin' | 'redacao' | 'analise-edital' | 'estatisticas' | 'jurisprudencia'; 
    historicoAberto: boolean;
    guiaAberto: boolean;
  } => {
    try {
      const decoded = decodeURIComponent(pathname).toLowerCase().replace(/\/+$/, '') || '/';
      const cleanPath = decoded.startsWith('/') ? decoded.slice(1) : decoded;

      if (!cleanPath || cleanPath === 'painel') {
        return { aba: 'painel', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'historicos' || cleanPath === 'historico') {
        return { aba: 'painel', historicoAberto: true, guiaAberto: false };
      }
      if (cleanPath === 'guia' || cleanPath === 'guia-estudos' || cleanPath === 'guia-de-estudos') {
        return { aba: 'painel', historicoAberto: false, guiaAberto: true };
      }
      if (cleanPath === 'ciclos' || cleanPath === 'ciclo') {
        return { aba: 'ciclo', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'cronograma' || cleanPath === 'planejamento') {
        return { aba: 'planejamento', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'material' || cleanPath === 'cursos') {
        return { aba: 'edital', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'revisões' || cleanPath === 'revisoes' || cleanPath === 'revisao') {
        return { aba: 'revisoes', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'simulado' || cleanPath === 'simulados') {
        return { aba: 'simulados', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'couch' || cleanPath === 'coach' || cleanPath === 'ia-coach') {
        return { aba: 'coach', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'edital' || cleanPath === 'analise-edital' || cleanPath === 'edital-ia') {
        return { aba: 'analise-edital', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'redação' || cleanPath === 'redacao' || cleanPath === 'redacoes') {
        return { aba: 'redacao', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'dados' || cleanPath === 'backup') {
        return { aba: 'dados', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'estatisticas' || cleanPath === 'estatistica' || cleanPath === 'stats') {
        return { aba: 'estatisticas', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'jurisprudencia' || cleanPath === 'jurisprudencias' || cleanPath === 'sumulas' || cleanPath === 'acordaos') {
        return { aba: 'jurisprudencia', historicoAberto: false, guiaAberto: false };
      }
      if (cleanPath === 'admin') {
        return { aba: 'admin', historicoAberto: false, guiaAberto: false };
      }
    } catch (e) {
      console.warn('Aviso ao analisar pathname da URL:', e);
    }
    return { aba: 'painel', historicoAberto: false, guiaAberto: false };
  };

  const getPathForAba = (aba: string, historicoAberto = false, guiaAberto = false): string => {
    if (aba === 'painel' && guiaAberto) return '/guia';
    if (aba === 'painel' && historicoAberto) return '/historicos';
    switch (aba) {
      case 'painel': return '/painel';
      case 'ciclo': return '/ciclos';
      case 'planejamento': return '/cronograma';
      case 'edital': return '/material';
      case 'revisoes': return '/revisões';
      case 'simulados': return '/simulado';
      case 'coach': return '/couch';
      case 'analise-edital': return '/edital';
      case 'redacao': return '/redação';
      case 'dados': return '/dados';
      case 'estatisticas': return '/estatisticas';
      case 'jurisprudencia': return '/jurisprudencia';
      case 'admin': return '/admin';
      default: return '/painel';
    }
  };

  // Monitorar abas e subvisões (histórico e guia de estudos) a partir da URL
  const initialAbaInfo = getAbaInfoFromPath(typeof window !== 'undefined' ? window.location.pathname : '/');
  const [abaAtiva, setAbaAtivaState] = useState<'painel' | 'ciclo' | 'planejamento' | 'edital' | 'revisoes' | 'simulados' | 'coach' | 'dados' | 'admin' | 'redacao' | 'analise-edital' | 'estatisticas' | 'jurisprudencia'>(initialAbaInfo.aba);
  const [historicoCompletoAberto, setHistoricoCompletoAberto] = useState<boolean>(initialAbaInfo.historicoAberto);
  const [guiaAberto, setGuiaAberto] = useState<boolean>(initialAbaInfo.guiaAberto);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [mobileMoreDrawerOpen, setMobileMoreDrawerOpen] = useState<boolean>(false);

  // Fechar menus/drawers mobile com tecla Escape (Acessibilidade WCAG)
  useEffect(() => {
    if (!mobileMenuOpen && !mobileMoreDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setMobileMoreDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, mobileMoreDrawerOpen]);

  // Navegar para uma aba atualizando a URL no histórico do navegador
  const navegarParaAba = (
    novaAba: 'painel' | 'ciclo' | 'planejamento' | 'edital' | 'revisoes' | 'simulados' | 'coach' | 'dados' | 'admin' | 'redacao' | 'analise-edital' | 'estatisticas' | 'jurisprudencia', 
    abrirHistorico = false,
    abrirGuia = false
  ) => {
    setAbaAtivaState(novaAba);
    setHistoricoCompletoAberto(abrirHistorico);
    setGuiaAberto(abrirGuia);
    setMobileMenuOpen(false);
    setMobileMoreDrawerOpen(false);

    const novoPath = getPathForAba(novaAba, abrirHistorico, abrirGuia);
    if (typeof window !== 'undefined' && window.location.pathname !== novoPath) {
      window.history.pushState({ aba: novaAba, historicoAberto: abrirHistorico, guiaAberto: abrirGuia }, '', novoPath);
    }
  };

  // Escutar eventos popstate do navegador (botões Voltar/Avançar)
  useEffect(() => {
    const handlePopState = () => {
      const info = getAbaInfoFromPath(window.location.pathname);
      setAbaAtivaState(info.aba);
      setHistoricoCompletoAberto(info.historicoAberto);
      setGuiaAberto(info.guiaAberto);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Setter compatível para componentes filhos
  const setAbaAtiva = (novaAba: 'painel' | 'ciclo' | 'planejamento' | 'edital' | 'revisoes' | 'simulados' | 'coach' | 'dados' | 'admin' | 'redacao' | 'analise-edital' | 'estatisticas' | 'jurisprudencia') => {
    navegarParaAba(novaAba, false, false);
  };

  // Sincronizadores e Triggers de Salvamento
  const handleAtualizarAula = (materiaId: string, aulaAtualizada: Aula) => {
    lastLocalActionMsRef.current = Date.now();
    const novasMaterias = materias.map(m => {
      if (m.id !== materiaId) return m;
      let aulaEncontrada = false;
      const novasAulas = m.aulas.map(a => {
        if (a.id === aulaAtualizada.id || (aulaAtualizada.numero !== undefined && a.numero === aulaAtualizada.numero)) {
          aulaEncontrada = true;
          return { ...a, ...aulaAtualizada };
        }
        return a;
      });
      return {
        ...m,
        aulas: aulaEncontrada ? novasAulas : [...novasAulas, aulaAtualizada]
      };
    });

    materiasRef.current = novasMaterias;
    setMaterias(novasMaterias);
    salvarMaterias(novasMaterias);
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    pushLiveSyncState('full', true);
    if (userSessionRef.current?.user?.id) {
      sendDadosToCloud(userSessionRef.current.user.id);
    }
  };

  const handleSalvarMaterias = async (novasMaterias: Materia[]): Promise<boolean> => {
    lastLocalActionMsRef.current = Date.now();
    materiasRef.current = novasMaterias;
    setMaterias(novasMaterias);
    salvarMaterias(novasMaterias);
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    pushLiveSyncState('full', true);
    if (userSessionRef.current?.user?.id) {
      return await sendDadosToCloud(userSessionRef.current.user.id);
    }
    return true;
  };

  const handleSalvarCiclo = (novoCiclo: CicloEstudo) => {
    cicloRef.current = novoCiclo;
    setCiclo(novoCiclo);
    salvarCiclo(novoCiclo);
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
  };

  const handleSalvarSimulados = (novosSimulados: Simulado[]) => {
    simuladosRef.current = novosSimulados;
    setSimulados(novosSimulados);
    salvarSimulados(novosSimulados);
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
  };

  const handleSalvarRevisoes = (novasRevisoes: RevisaoEspacada[]) => {
    revisoesRef.current = novasRevisoes;
    setRevisoes(novasRevisoes);
    salvarRevisoes(novasRevisoes);
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
  };

  const handleImportarEditalCompleto = (
    novasMaterias: Materia[],
    novoCicloItens: any[],
    banca: string,
    totalQuestoes: number,
    simuladoDist: any
  ) => {
    // 1. Atualizar matérias
    materiasRef.current = novasMaterias;
    setMaterias(novasMaterias);
    salvarMaterias(novasMaterias);

    // 2. Atualizar ciclo
    const cicloAtualizado: CicloEstudo = {
      id: `ciclo_importado_${Date.now()}`,
      nome: `Ciclo Importado - Pós-Edital`,
      itens: novoCicloItens.map((item, idx) => ({
        id: `ic_${idx + 1}`,
        materiaId: item.materiaId,
        tempoMinutos: item.tempoMinutos || 90,
        Ordem: idx + 1
      })),
      itemAtualIndice: 0
    };
    cicloRef.current = cicloAtualizado;
    setCiclo(cicloAtualizado);
    salvarCiclo(cicloAtualizado);

    // 3. Atualizar simulados (se houver distribuição)
    if (totalQuestoes && simuladoDist && Object.keys(simuladoDist).length > 0) {
      const templateSimulado: Simulado = {
        id: `sim_template_${Date.now()}`,
        titulo: `Simulado Pós-Edital Oficial - ${banca || 'Banca'}`,
        data: getHojeBrasiliaStr(),
        banca: banca || 'Estratégia',
        totalQuestoes: totalQuestoes,
        realizado: false,
        questoesAcertadas: 0,
        questoesErradas: 0,
        desempenhoPorMateria: Object.keys(simuladoDist).reduce((acc: any, key) => {
          const matchMateria = novasMaterias.find(m => m.id === key);
          if (matchMateria) {
            acc[key] = {
              questoes: simuladoDist[key],
              acertos: 0,
              erros: 0
            };
          }
          return acc;
        }, {}),
        observacoes: 'Modelo de simulado gerado automaticamente pela IA a partir do edital.'
      };
      
      const novosSimulados = [templateSimulado, ...simulados];
      simuladosRef.current = novosSimulados;
      setSimulados(novosSimulados);
      salvarSimulados(novosSimulados);
    }

    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());

    // 4. Alternar para o Painel Geral
    setAbaAtiva('painel');
  };

  // REINICIAR STATUS DAS AULAS PARA PRÓXIMO CICLO DO EDITAL (Preserva 100% de histórico, horas e questões - ACH-F4-05)
  const handleReiniciarCicloAulas = () => {
    setMaterias(prevMaterias => {
      const atualizadas = prevMaterias.map(m => ({
        ...m,
        aulas: m.aulas.map(a => ({
          ...a,
          status: StatusAula.NaoIniciado,
          progressoPercentual: 0,
          paginasLidas: 0,
          topicos: a.topicos ? a.topicos.map(t => ({ ...t, concluido: false })) : a.topicos,
          dataConclusao: undefined
        }))
      }));
      materiasRef.current = atualizadas;
      salvarMaterias(atualizadas);
      return atualizadas;
    });
    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    window.dispatchEvent(new CustomEvent('superestrategico_live_push', { detail: { scope: 'full', isExplicitUserAction: true } }));
  };

  // ADICIONAR LOG SESSÃO (Suporta registro individual ou múltiplos registros/aulas em lote)
  const handleAdicionarLogSessao = (
    entrada: Omit<LogSessao, 'id'> | LogSessaoBatchItem | (Omit<LogSessao, 'id'> | LogSessaoBatchItem)[]
  ) => {
    const rawItems = Array.isArray(entrada) ? entrada : [entrada];
    if (rawItems.length === 0) return;

    // Normalizar para lista de LogSessaoBatchItem
    const batchItems: LogSessaoBatchItem[] = rawItems.map(item => {
      if ('log' in item) {
        return item as LogSessaoBatchItem;
      }
      return { log: item as Omit<LogSessao, 'id'> };
    });

    const now = Date.now();
    const novosLogs: LogSessao[] = batchItems.map((item, idx) => ({
      ...item.log,
      id: `log_${now}_${idx}_${Math.random().toString(36).substring(2, 7)}`
    }));

    // 1. Atualizar histórico atomicamente e sincronizar ref ANTES do push SSE (AUD-N26)
    const historicoAtualizado = [...novosLogs, ...(historicoRef.current || [])];
    historicoRef.current = historicoAtualizado;
    salvarHistorico(historicoAtualizado);
    setHistorico(historicoAtualizado);

    // 2. Atualizar matérias e aulas atomicamente (sincronizado antes do cálculo de revisões em ciclo_disciplina)
    const materiasBase = materiasRef.current || materias;
    const novasMateriasCalculadas = materiasBase.map(m => {
        // Verificar se algum item afeta esta matéria (ACH-F12-01: suporta IDs canônicos, aliases e siglas)
        // Tríade de Isolamento: Apenas sessões locais formais do TCU afetam os contadores de aula do edital
        const itensMateria = batchItems
          .filter(b => isLogTcuLocal(b.log))
          .filter(b => casarMateriaLog(m, b.log.materiaId));
        if (itensMateria.length === 0) return m;

        return {
          ...m,
          aulas: m.aulas.map(a => {
            const itensAula = itensMateria.filter(b => b.log.aulaId === a.id);
            if (itensAula.length === 0) return a;

            return itensAula.reduce((aulaAcumulada, itemAula) => {
              const log = itemAula.log;
              const updateExplicit = itemAula.aulaUpdate;

              const novasHoras = Number(((aulaAcumulada.horasEstudadas || 0) + (log.duracaoMinutos / 60)).toFixed(4));
              const novasQuestResolv = (aulaAcumulada.questoesResolvidas || 0) + log.questoesResolvidas;
              const novasQuestAcertadas = (aulaAcumulada.questoesAcertadas || 0) + log.questoesAcertadas;
              const novasQuestErradas = (aulaAcumulada.questoesErradas || 0) + log.questoesErradas;

              const topicosBaseRaw = updateExplicit?.topicos !== undefined
                ? updateExplicit.topicos
                : aulaAcumulada.topicos;

              // Acumular questões por tópico da sessão (Requisito 3 / ACH-F8-03)
              const mapTopicosAntigos = new Map<string, any>(
                (aulaAcumulada.topicos || []).map((t: any) => [t.id, t])
              );
              const topicosBase = topicosBaseRaw
                ? topicosBaseRaw.map((t: any) => {
                    const prevT = mapTopicosAntigos.get(t.id);
                    const deltaTopico = log.topicosQuestoes?.[t.id];
                    const baseAc = prevT !== undefined ? (Number(prevT.questoesAcertadas) || 0) : (Number(t.questoesAcertadas) || 0);
                    const baseErr = prevT !== undefined ? (Number(prevT.questoesErradas) || 0) : (Number(t.questoesErradas) || 0);
                    const addAc = Math.max(0, Number(deltaTopico?.acertos) || 0);
                    const addErr = Math.max(0, Number(deltaTopico?.erros) || 0);
                    const nextAc = baseAc + addAc;
                    const nextErr = baseErr + addErr;
                    const nextRes = nextAc + nextErr;
                    // Se o usuário resolveu questões neste tópico na sessão, ou se já estava marcado no updateExplicit
                    const foiConcluido = Boolean(t.concluido) || (addAc + addErr) > 0 || updateExplicit?.status === StatusAula.Concluido;
                    return {
                      ...t,
                      concluido: foiConcluido,
                      questoesResolvidas: nextRes,
                      questoesAcertadas: nextAc,
                      questoesErradas: nextErr
                    };
                  })
                : undefined;

              // Páginas e progresso explícito (avaliados antes para proteger contra auto-conclusão em progresso parcial — AUD-04)
              const paginasLidas = updateExplicit?.paginasLidas !== undefined
                ? updateExplicit.paginasLidas
                : (log.paginaParou !== undefined ? log.paginaParou : aulaAcumulada.paginasLidas);

              const paginasTotais = updateExplicit?.paginasTotais !== undefined
                ? updateExplicit.paginasTotais
                : (log.paginasTotais !== undefined ? log.paginasTotais : aulaAcumulada.paginasTotais);

              const progressoExplicito = updateExplicit?.progressoPercentual !== undefined
                ? updateExplicit.progressoPercentual
                : (log.progressoPercentual !== undefined
                    ? log.progressoPercentual
                    : (aulaAcumulada.progressoPercentual !== undefined &&
                       aulaAcumulada.progressoPercentual > 0 &&
                       aulaAcumulada.progressoPercentual < 100
                        ? aulaAcumulada.progressoPercentual
                        : undefined));

              // Regra Estrita de Tópicos (Requisito 2 / ACH-F8-01) + Progresso Parcial Explícito (AUD-04)
              const {
                novoStatus,
                temTopicosNaoConcluidos,
                temTopicosParciaisPendentes
              } = determinarStatusAulaReconciliada({
                statusAtual: aulaAcumulada.status,
                tipoLog: log.tipo,
                questoesLog: log.questoesResolvidas,
                novasQuestResolv,
                novasQuestAcertadas,
                topicosBase,
                updateExplicitStatus: updateExplicit?.status,
                progressoExplicito,
                paginasLidas,
                paginasTotais
              });

              let progressoPercentual = updateExplicit?.progressoPercentual !== undefined
                ? updateExplicit.progressoPercentual
                : (log.progressoPercentual !== undefined ? log.progressoPercentual : aulaAcumulada.progressoPercentual);

              if (novoStatus === StatusAula.Concluido) {
                progressoPercentual = 100;
              } else if (topicosBase && topicosBase.length > 0) {
                const concluidosCount = topicosBase.filter(t => t.concluido).length;
                progressoPercentual = Math.round((concluidosCount / topicosBase.length) * 100);
              } else if (paginasTotais && paginasTotais > 0 && paginasLidas !== undefined) {
                progressoPercentual = Math.min(100, Math.round((paginasLidas / paginasTotais) * 100));
              }

              // Sincroniza tópicos: se a aula foi explicitamente concluída como um todo sem seleção parcial, marca todos como concluídos
              const topicosAtualizados = (novoStatus === StatusAula.Concluido && !temTopicosParciaisPendentes && topicosBase && topicosBase.length > 0)
                ? topicosBase.map(t => ({ ...t, concluido: true }))
                : topicosBase;

              return {
                ...aulaAcumulada,
                horasEstudadas: novasHoras,
                questoesResolvidas: novasQuestResolv,
                questoesAcertadas: novasQuestAcertadas,
                questoesErradas: novasQuestErradas,
                status: novoStatus,
                paginasLidas,
                paginasTotais,
                progressoPercentual,
                topicos: topicosAtualizados,
                dataConclusao: novoStatus === StatusAula.Concluido 
                  ? (aulaAcumulada.dataConclusao || formatarDataBrasilia(log.data) || getHojeBrasiliaStr()) 
                  : (updateExplicit?.status && updateExplicit.status !== StatusAula.Concluido ? undefined : aulaAcumulada.dataConclusao)
              };
            }, a);
          })
        };
      });

      materiasRef.current = novasMateriasCalculadas;
      salvarMaterias(novasMateriasCalculadas);
      setMaterias(novasMateriasCalculadas);

    // 3. Automatização de Revisões Espaçadas de 24h para sessões de estudo produtivo (ACH-F7-01: inclui Questões/Teoria/Vídeo/Flashcards e ancora D+1 na data da sessão)
    const novasRevisoesAuto: RevisaoEspacada[] = [];
    const revisoesAtualizarDataMap = new Map<string, string>();
    const hojeBrasilia = getHojeBrasiliaStr();

    const calcularDataAlvoD1Iso = (dataLogIso?: string): string => {
      const dataCivilBase = (dataLogIso ? formatarDataBrasilia(dataLogIso) : '') || hojeBrasilia;
      const partes = dataCivilBase.split('-').map(Number);
      const [bAno, bMes, bDia] = partes.length === 3 && partes.every(Number.isFinite)
        ? partes
        : hojeBrasilia.split('-').map(Number);
      return new Date(Date.UTC(bAno, bMes - 1, bDia + 1, 12, 0, 0)).toISOString();
    };

    const revisoesExistentes = revisoesRef.current || revisoes;

    const modoRevisao = typeof window !== 'undefined'
      ? (localStorage.getItem('superestrategico_modo_revisao') || 'ciclo_disciplina')
      : 'ciclo_disciplina';

    // Se o aluno usa o método clássico SRS de Ebbinghaus (24h/7d/30d)
    if (modoRevisao === 'ebbinghaus_srs') {
      batchItems.forEach((bItem, i) => {
        const log = bItem.log;
        // Qualquer sessão de estudo produtivo (Teoria, Vídeo, Questões, Flashcards), exceto quando já é uma sessão de Revisão
        if (log.tipo !== 'Revisão') {
          const canonMatId = resolveCanonicalMateriaId(log.materiaId) || log.materiaId;
          const materiaInfo = (materiasRef.current || materias).find(m => casarMateriaLog(m, log.materiaId));
          const aulaInfo = materiaInfo?.aulas.find(a => a.id === log.aulaId);
          const alvoD1Iso = calcularDataAlvoD1Iso(log.data);
          const dataCriacaoIso = log.data || new Date().toISOString();

          // Verificar se já existe uma revisão pendente (não concluída) para esta mesma aula/matéria (ACH-F12-02)
          const jaExistePendente = revisoesExistentes.find(
            r => !r.concluida && (casarMateriaLog(materiaInfo, r.materiaId) || r.materiaId === canonMatId) && r.aulaId === log.aulaId
          );

          // Verificar se também já não adicionamos neste mesmo lote de batchItems
          const jaAdicionadoNoLote = novasRevisoesAuto.find(
            r => (casarMateriaLog(materiaInfo, r.materiaId) || r.materiaId === canonMatId) && r.aulaId === log.aulaId
          );

          if (jaExistePendente) {
            // Já existe card pendente: atualiza a data alvo para D+1 da sessão sem duplicar o card
            revisoesAtualizarDataMap.set(jaExistePendente.id, alvoD1Iso);
          } else if (jaAdicionadoNoLote) {
            if (alvoD1Iso > jaAdicionadoNoLote.dataRevisaoAlvo) {
              jaAdicionadoNoLote.dataRevisaoAlvo = alvoD1Iso;
            }
          } else {
            novasRevisoesAuto.push({
              id: `rev_auto_${now}_${i}`,
              materiaId: canonMatId,
              aulaId: log.aulaId,
              titulo: `Revisão de 24h: ${materiaInfo?.sigla || ''} - Aula ${aulaInfo ? aulaInfo.numero.toString().padStart(2, '0') : ''}`,
              dataCriacao: dataCriacaoIso,
              dataRevisaoAlvo: alvoD1Iso,
              intervaloDias: 1,
              concluida: false,
              etapa: 1,
              historico: [
                { data: dataCriacaoIso, status: 'agendada' }
              ]
            });
          }
        }
      });
    } else {
      // Método TCU: Revisão por Conclusão de Disciplina (Retorno à Aula 01) (ACH-F13-03)
      const listaMateriasAtual = materiasRef.current || materias;
      batchItems.forEach((bItem) => {
        const log = bItem.log;
        const mat = listaMateriasAtual.find(m => casarMateriaLog(m, log.materiaId));
        if (mat) {
          const totalAulas = mat.aulas.length;
          const concluidas = mat.aulas.filter(isAulaConcluidaEfetiva).length;
          if (totalAulas > 0 && concluidas === totalAulas) {
            const jaExisteCicloCard = revisoesExistentes.find(
              r => !r.concluida && casarMateriaLog(mat, r.materiaId) && r.etapa === 99
            );
            if (!jaExisteCicloCard) {
              novasRevisoesAuto.push({
                id: `rev_ciclo_${mat.id}_${now}`,
                materiaId: mat.id,
                aulaId: mat.aulas[0]?.id || 'Aula_01',
                titulo: `🎉 Ciclo 1 Concluído: [${mat.sigla}] - Retornar à Aula 01 para Revisão Geral`,
                dataCriacao: new Date().toISOString(),
                dataRevisaoAlvo: new Date().toISOString(),
                intervaloDias: 0,
                concluida: false,
                etapa: 99,
                historico: [{ data: new Date().toISOString(), status: 'agendada' }]
              });
            }
          }
        }
      });
    }

    if (novasRevisoesAuto.length > 0 || revisoesAtualizarDataMap.size > 0) {
      let revisoesAtualizadas = (revisoesRef.current || revisoes).map(r => {
        const novaDataAlvo = revisoesAtualizarDataMap.get(r.id);
        if (novaDataAlvo) {
          return {
            ...r,
            dataRevisaoAlvo: novaDataAlvo,
            historico: [
              ...r.historico,
              { data: new Date().toISOString(), status: 'agendada' as const }
            ]
          };
        }
        return r;
      });

      if (novasRevisoesAuto.length > 0) {
        revisoesAtualizadas = [...revisoesAtualizadas, ...novasRevisoesAuto];
      }

      revisoesRef.current = revisoesAtualizadas;
      salvarRevisoes(revisoesAtualizadas);
      setRevisoes(revisoesAtualizadas);
    }

    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());

    // 4. Sincronização em tempo real (LiveSync SSE) e Nuvem (Supabase)
    pushLiveSyncState('full', true);
    if (userSession?.user?.id) {
      sendDadosToCloud(userSession.user.id);
    }
  };

  // Helper para reavaliar status, progresso e dataConclusao de uma aula após exclusão/edição de log (ACH-F7-04 & ACH-F10-04)
  const reavaliarAulaPosMutacaoHistorico = (
    aula: Aula,
    novasHoras: number,
    novasQ: number,
    novosAc: number,
    novosErr: number,
    historicoAtualizado: LogSessao[],
    materiaIdAlvo?: string
  ): Aula => {
    const canonMatAlvo = materiaIdAlvo ? resolveCanonicalMateriaId(materiaIdAlvo) : '';
    const logsRestantesAula = (historicoAtualizado || []).filter(l => {
      if (!l) return false;
      if (canonMatAlvo && resolveCanonicalMateriaId(l.materiaId) !== canonMatAlvo) return false;
      if (l.aulaId === aula.id || (l.aulaId && l.aulaId.toUpperCase() === aula.id.toUpperCase())) return true;
      const matchNum = l.aulaId?.match(/(\d+)$/);
      return matchNum ? Number(matchNum[1]) === aula.numero : false;
    });
    const temTopicos = Boolean(aula.topicos && aula.topicos.length > 0);

    // ACH-F10-04: Se a aula perdeu TODAS as sessões de histórico após uma exclusão, zera 100% dos contadores órfãos e tópicos
    if (logsRestantesAula.length === 0) {
      const topicosZerados = temTopicos
        ? aula.topicos!.map(t => ({
            ...t,
            concluido: false,
            questoesResolvidas: undefined,
            questoesAcertadas: undefined,
            questoesErradas: undefined
          }))
        : aula.topicos;
      return {
        ...aula,
        topicos: topicosZerados,
        horasEstudadas: 0,
        questoesResolvidas: 0,
        questoesAcertadas: 0,
        questoesErradas: 0,
        paginasLidas: 0,
        status: StatusAula.NaoIniciado,
        progressoPercentual: 0,
        dataConclusao: undefined
      };
    }

    // Reconciliar questões por tópico a partir dos logs remanescentes se algum log tinha topicosQuestoes (ACH-F8-07)
    const temLogsComTopicosQuestoes = logsRestantesAula.some(l => l.topicosQuestoes && Object.keys(l.topicosQuestoes).length > 0);
    const topicosReconciliados = temTopicos
      ? aula.topicos!.map(t => {
          if (temLogsComTopicosQuestoes) {
            let acTop = 0;
            let errTop = 0;
            logsRestantesAula.forEach(l => {
              const dt = l.topicosQuestoes?.[t.id];
              if (dt) {
                acTop += Math.max(0, Number(dt.acertos) || 0);
                errTop += Math.max(0, Number(dt.erros) || 0);
              }
            });
            return {
              ...t,
              questoesResolvidas: acTop + errTop,
              questoesAcertadas: acTop,
              questoesErradas: errTop
            };
          }
          return t;
        })
      : aula.topicos;

    const todosTopicosConcluidos = Boolean(topicosReconciliados && topicosReconciliados.length > 0 && topicosReconciliados.every(t => t.concluido));
    const algumTopicoConcluido = Boolean(topicosReconciliados && topicosReconciliados.length > 0 && topicosReconciliados.some(t => t.concluido));

    // Se restaram logs e a aula estava concluída, garante que dataConclusao reflita o log mais recente remanescente
    let novaDataConclusao = aula.dataConclusao;
    if (aula.status === StatusAula.Concluido && logsRestantesAula.length > 0 && (!temTopicos || todosTopicosConcluidos || !algumTopicoConcluido)) {
      const datasValidas = logsRestantesAula
        .map(l => formatarDataBrasilia(l.data))
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();
      if (datasValidas.length > 0) {
        novaDataConclusao = datasValidas[datasValidas.length - 1];
      }
    } else if (aula.status === StatusAula.Concluido && algumTopicoConcluido && !todosTopicosConcluidos) {
      // Tinha apenas progresso parcial de página/tópico sem conclusão total
      return {
        ...aula,
        topicos: topicosReconciliados,
        horasEstudadas: novasHoras,
        questoesResolvidas: novasQ,
        questoesAcertadas: novosAc,
        questoesErradas: novosErr,
        status: StatusAula.LendoPDF,
        progressoPercentual: Math.min(99, aula.progressoPercentual || 50),
        dataConclusao: undefined
      };
    }

    return {
      ...aula,
      topicos: topicosReconciliados,
      horasEstudadas: novasHoras,
      questoesResolvidas: novasQ,
      questoesAcertadas: novosAc,
      questoesErradas: novosErr,
      dataConclusao: novaDataConclusao
    };
  };

  // Editar um registro histórico existente com recálculo atômico das métricas da aula (ACH-F4-06, ACH-F7-04 & ACH-F10-05)
  const handleEditarLog = (logId: string, updates: Partial<LogSessao>) => {
    // Captura síncrona do log a ser editado diretamente do ref (imune a closure assíncrona do React 19)
    const logAntigo = historicoRef.current.find(l => l.id === logId);
    const uid = userSession?.user?.id || '';
    const cleanTargetId = extractCleanLogId(logId, uid);
    const logEfetivo = logAntigo || historicoRef.current.find(l => extractCleanLogId(l.id, uid) === cleanTargetId);
    if (!logEfetivo) return;

    const nowIso = new Date().toISOString();
    // ACH-F10-05: Marca o log como pendente de sincronização para atualizar a linha em historico_logs no Supabase
    syncedLogIds.current.delete(logId);
    syncedLogIds.current.delete(cleanTargetId);
    if (uid) syncedLogIds.current.delete(`${uid}_${cleanTargetId}`);
    persistSyncedLogIds(syncedLogIds.current);

    const prevHistEdicao = historicoRef.current || [];
    const idxEdicao = prevHistEdicao.findIndex(l => l.id === logId || extractCleanLogId(l.id, uid) === cleanTargetId);
    if (idxEdicao === -1) return;
    const logAtualizado: LogSessao = {
      ...prevHistEdicao[idxEdicao],
      ...updates,
      materiaId: resolveCanonicalMateriaId(updates.materiaId || prevHistEdicao[idxEdicao].materiaId) || (updates.materiaId || prevHistEdicao[idxEdicao].materiaId),
      updatedAt: nowIso
    };
    const historicoPosEdicao: LogSessao[] = [...prevHistEdicao];
    historicoPosEdicao[idxEdicao] = logAtualizado;
    historicoRef.current = historicoPosEdicao;
    salvarHistorico(historicoPosEdicao);
    setHistorico(historicoPosEdicao);

    const oldMatCanon = resolveCanonicalMateriaId(logEfetivo.materiaId) || logEfetivo.materiaId;
    const novaMatId = resolveCanonicalMateriaId(updates.materiaId || logEfetivo.materiaId) || (updates.materiaId || logEfetivo.materiaId);
    const novaAulaId = updates.aulaId || logEfetivo.aulaId;
    const mudouAlvo = novaMatId !== oldMatCanon || novaAulaId !== logEfetivo.aulaId;

    if (mudouAlvo) {
      const novosMin = updates.duracaoMinutos !== undefined ? updates.duracaoMinutos : logEfetivo.duracaoMinutos;
      const novasQ = updates.questoesResolvidas !== undefined ? updates.questoesResolvidas : logEfetivo.questoesResolvidas;
      const novosAc = updates.questoesAcertadas !== undefined ? updates.questoesAcertadas : logEfetivo.questoesAcertadas;
      const novosErr = updates.questoesErradas !== undefined ? updates.questoesErradas : logEfetivo.questoesErradas;

      const novasMaterias = (materiasRef.current || materias).map(m => {
        const mCanon = resolveCanonicalMateriaId(m.id) || m.id;
        if (mCanon !== oldMatCanon && mCanon !== novaMatId) return m;
        return {
          ...m,
          aulas: m.aulas.map(a => {
            // Deduz valores antigos da aula original e reavalia status (ACH-F7-04)
            if (mCanon === oldMatCanon && (a.id === logEfetivo.aulaId || a.id.toUpperCase() === logEfetivo.aulaId?.toUpperCase())) {
              const hRest = Number(Math.max(0, (a.horasEstudadas || 0) - (logEfetivo.duracaoMinutos / 60)).toFixed(4));
              const qRest = Math.max(0, (a.questoesResolvidas || 0) - logEfetivo.questoesResolvidas);
              const acRest = Math.max(0, (a.questoesAcertadas || 0) - logEfetivo.questoesAcertadas);
              const errRest = Math.max(0, (a.questoesErradas || 0) - logEfetivo.questoesErradas);
              return reavaliarAulaPosMutacaoHistorico(a, hRest, qRest, acRest, errRest, historicoPosEdicao, mCanon);
            }
            // Adiciona valores novos à aula de destino
            if (mCanon === novaMatId && (a.id === novaAulaId || a.id.toUpperCase() === novaAulaId?.toUpperCase())) {
              return {
                ...a,
                horasEstudadas: Number(((a.horasEstudadas || 0) + (novosMin / 60)).toFixed(4)),
                questoesResolvidas: (a.questoesResolvidas || 0) + novasQ,
                questoesAcertadas: (a.questoesAcertadas || 0) + novosAc,
                questoesErradas: (a.questoesErradas || 0) + novosErr,
                status: a.status === StatusAula.NaoIniciado ? StatusAula.LendoPDF : a.status
              };
            }
            return a;
          })
        };
      });
      materiasRef.current = novasMaterias;
      salvarMaterias(novasMaterias);
      setMaterias(novasMaterias);
    } else {
      const deltaMin = (updates.duracaoMinutos !== undefined ? updates.duracaoMinutos : logEfetivo.duracaoMinutos) - logEfetivo.duracaoMinutos;
      const deltaQ = (updates.questoesResolvidas !== undefined ? updates.questoesResolvidas : logEfetivo.questoesResolvidas) - logEfetivo.questoesResolvidas;
      const deltaAc = (updates.questoesAcertadas !== undefined ? updates.questoesAcertadas : logEfetivo.questoesAcertadas) - logEfetivo.questoesAcertadas;
      const deltaErr = (updates.questoesErradas !== undefined ? updates.questoesErradas : logEfetivo.questoesErradas) - logEfetivo.questoesErradas;

      if (deltaMin !== 0 || deltaQ !== 0 || deltaAc !== 0 || deltaErr !== 0) {
        const novasMaterias = (materiasRef.current || materias).map(m => {
          const mCanon = resolveCanonicalMateriaId(m.id) || m.id;
          if (mCanon !== oldMatCanon) return m;
          return {
            ...m,
            aulas: m.aulas.map(a => {
              if (a.id !== logEfetivo.aulaId && a.id.toUpperCase() !== logEfetivo.aulaId?.toUpperCase()) return a;
              const novasHoras = Number(Math.max(0, (a.horasEstudadas || 0) + (deltaMin / 60)).toFixed(4));
              const novasQ = Math.max(0, (a.questoesResolvidas || 0) + deltaQ);
              const novasAc = Math.max(0, (a.questoesAcertadas || 0) + deltaAc);
              const novasErr = Math.max(0, (a.questoesErradas || 0) + deltaErr);
              return reavaliarAulaPosMutacaoHistorico(a, novasHoras, novasQ, novasAc, novasErr, historicoPosEdicao, mCanon);
            })
          };
        });
        materiasRef.current = novasMaterias;
        salvarMaterias(novasMaterias);
        setMaterias(novasMaterias);
      }
    }

    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    pushLiveSyncState('full', true);
    if (userSession?.user?.id) {
      sendDadosToCloud(userSession.user.id);
    }
  };

  // Excluir um registro de histórico com remoção proporcional dos valores da aula, reversão de status órfão e registro de tombstone (ACH-F4-06, ACH-F7-04 & ACH-F10-01/04)
  const handleExcluirLog = (logId: string) => {
    const uid = userSession?.user?.id || '';
    const cleanId = extractCleanLogId(logId, uid);
    deletedLogIdsRef.current.add(logId);
    if (cleanId) deletedLogIdsRef.current.add(cleanId);
    if (uid && cleanId) {
      deletedLogIdsRef.current.add(`${uid}_${cleanId}`);
    }
    persistDeletedLogIds(deletedLogIdsRef.current);

    syncedLogIds.current.delete(logId);
    if (cleanId) syncedLogIds.current.delete(cleanId);
    if (uid && cleanId) syncedLogIds.current.delete(`${uid}_${cleanId}`);
    persistSyncedLogIds(syncedLogIds.current);

    // Captura síncrona do log a ser removido diretamente do ref (imune a closure assíncrona do React 19)
    const logRemovido = historicoRef.current.find(
      l => l.id === logId || l.id === cleanId || extractCleanLogId(l.id, uid) === cleanId
    );

    const novoHistorico = historicoRef.current.filter(
      l => l.id !== logId && l.id !== cleanId && extractCleanLogId(l.id, uid) !== cleanId
    );
    historicoRef.current = novoHistorico;
    setHistorico(novoHistorico);
    salvarHistorico(novoHistorico);

    if (logRemovido) {
      const targetMatCanon = resolveCanonicalMateriaId(logRemovido.materiaId) || logRemovido.materiaId;
      // Reconcilia de forma determinística e síncrona antes do pushLiveSyncState (AUD-N26)
      const novasMaterias = reconciliarAulasComHistoricoAtivo(materiasRef.current || materias, novoHistorico, [targetMatCanon]);
      materiasRef.current = novasMaterias;
      salvarMaterias(novasMaterias);
      setMaterias(novasMaterias);
    }

    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    pushLiveSyncState('full', true);
    if (userSession?.user?.id) {
      sendDadosToCloud(userSession.user.id);
    }
  };

  // Purgar/Limpar todos os logs e contadores órfãos de uma disciplina específica (ex.: Direito Processual Civil - CPC) (ACH-F10-04/07)
  const handleLimparHistoricoMateria = async (materiaId: string) => {
    const canonMatId = resolveCanonicalMateriaId(materiaId) || materiaId;
    const uid = userSession?.user?.id || '';
    const matObj = materiasRef.current.find(m => (resolveCanonicalMateriaId(m.id) || m.id) === canonMatId);
    const siglaUpper = matObj?.sigla?.toUpperCase() || '';

    const logsDaMateria = historicoRef.current.filter(
      l => Boolean(l) && (
        resolveCanonicalMateriaId(l.materiaId) === canonMatId ||
        (siglaUpper && l.materiaId?.toUpperCase() === siglaUpper)
      )
    );

    logsDaMateria.forEach(l => {
      if (!l.id) return;
      const clean = extractCleanLogId(l.id, uid);
      deletedLogIdsRef.current.add(l.id);
      if (clean) deletedLogIdsRef.current.add(clean);
      if (uid && clean) deletedLogIdsRef.current.add(`${uid}_${clean}`);
      syncedLogIds.current.delete(l.id);
      if (clean) syncedLogIds.current.delete(clean);
      if (uid && clean) syncedLogIds.current.delete(`${uid}_${clean}`);
    });
    persistDeletedLogIds(deletedLogIdsRef.current);
    persistSyncedLogIds(syncedLogIds.current);

    const novoHistorico = historicoRef.current.filter(
      l => Boolean(l) &&
        resolveCanonicalMateriaId(l.materiaId) !== canonMatId &&
        (!siglaUpper || l.materiaId?.toUpperCase() !== siglaUpper)
    );
    historicoRef.current = novoHistorico;
    setHistorico(novoHistorico);
    salvarHistorico(novoHistorico);

    // Zera todos os contadores e tópicos de todas as aulas desta disciplina sincronamente (AUD-N26)
    const novasMateriasPurge = reconciliarAulasComHistoricoAtivo(materiasRef.current || materias, novoHistorico, [canonMatId]);
    materiasRef.current = novasMateriasPurge;
    salvarMaterias(novasMateriasPurge);
    setMaterias(novasMateriasPurge);

    // Purga física também por materia_id na tabela historico_logs do Supabase
    if (isSupabaseConfigured && uid) {
      try {
        const session = await getValidSession();
        if (session?.access_token && session?.user?.id) {
          const authClient = getAuthenticatedClient(session.access_token);
          const candidateMateriaIds = Array.from(
            new Set([canonMatId, materiaId, siglaUpper, siglaUpper.toLowerCase()].filter(Boolean))
          );
          await authClient
            .from('historico_logs')
            .delete()
            .eq('user_id', session.user.id)
            .in('materia_id', candidateMateriaIds);
        }
      } catch (e) {
        console.warn('Aviso ao limpar registros da matéria em historico_logs:', e);
      }
    }

    localStorage.setItem('superestrategico_last_sync_time_raw', Date.now().toString());
    pushLiveSyncState('full', true);
    if (uid) {
      await sendDadosToCloud(uid);
    }
  };

  // Navegar direto para matéria do Edital quando clica no Dashboard
  const handleNavegarParaMateriaEdital = (materiaId: string) => {
    setMateriaEditalAtivaId(materiaId);
    setAbaAtiva('edital');
  };

  // Limpar os dados e resetar para recomeçar o edital (Reset Absolutamente Tudo)
  const handleResetarGeral = async (solicitarConfirmacao = true) => {
    if (solicitarConfirmacao) {
      if (!confirm("⚠️ ATENÇÃO: Deseja redefinir todo o progresso dos seus estudos para o estado inicial padrão? Isso apagará suas horas estudadas, simulados e configurações.")) {
        return;
      }
    }

    const isUserLoggedIn = Boolean(userSession?.user?.id);
    let session: any = null;
    let activeUserId = userSession?.user?.id;

    if (isSupabaseConfigured && isUserLoggedIn) {
      session = await getValidSession();
      if (!session?.access_token || !session?.user?.id) {
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshed?.session?.access_token && refreshed?.session?.user?.id) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
        }
      }

      if (!session?.access_token || !session?.user?.id) {
        alert('⚠️ Sua sessão na nuvem expirou ou é inválida. Por favor, faça login novamente antes de resetar seus dados para que a nuvem também seja limpa com segurança.');
        throw new Error('Sua sessão na nuvem expirou ou é inválida. Por favor, faça login novamente antes de resetar.');
      }
    }

    isSyncingFromCloud.current = true;
    setIsSyncingCloud(true);

    let serverTimeMs = Date.now();
    let nowStr = new Date(serverTimeMs).toLocaleString('pt-BR');

    // Deep clone para evitar mutação direta das instâncias estáticas
    const cleanMaterias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
    const cleanCiclo = JSON.parse(JSON.stringify(CICLO_PADRAO));

    if (isSupabaseConfigured && session?.user?.id && session?.access_token) {
      activeUserId = session.user.id;
      let client = getAuthenticatedClient(session.access_token);

      // 1. Deletar todos os registros de historico_logs deste usuário
      let { error: delErr } = await client
        .from('historico_logs')
        .delete()
        .eq('user_id', activeUserId)
        .select('id');

      if (delErr && isAuthOrRlsError(delErr)) {
        console.warn('Erro de RLS/Auth ao deletar historico_logs no reset geral, tentando renovar sessão...');
        const { data: refreshed, error: refErr } = await supabase.auth.refreshSession();
        if (!refErr && refreshed?.session?.user?.id && refreshed?.session?.access_token) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
          client = getAuthenticatedClient(session.access_token);
          const retry = await client
            .from('historico_logs')
            .delete()
            .eq('user_id', activeUserId)
            .select('id');
          delErr = retry.error;
        }
      }

      if (delErr) {
        console.error('Falha ao deletar historico_logs na nuvem:', delErr);
        isSyncingFromCloud.current = false;
        setIsSyncingCloud(false);
        const friendly = getFriendlySyncErrorMessage(delErr);
        alert(`❌ Erro ao limpar histórico na nuvem: ${friendly.friendly}`);
        throw new Error(`Erro ao deletar historico_logs: ${delErr.message}`);
      }

      // 2. Upsert dados limpos na tabela user_data_sync (configurações limpas e planejamento null)
      let { data: upsertData, error: syncErr } = await client
        .from('user_data_sync')
        .upsert({
          user_id: activeUserId,
          updated_at: new Date().toISOString(),
          materias: cleanMaterias,
          ciclo: cleanCiclo,
          simulados: [],
          revisoes: [],
          historico: [],
          planejamento_semanal: null,
          configuracoes: {}
        }, { onConflict: 'user_id' })
        .select('updated_at')
        .single();

      if (syncErr && isAuthOrRlsError(syncErr)) {
        console.warn('Erro de RLS/Auth ao atualizar user_data_sync no reset geral, tentando renovar sessão...');
        const { data: refreshed, error: refErr } = await supabase.auth.refreshSession();
        if (!refErr && refreshed?.session?.user?.id && refreshed?.session?.access_token) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
          client = getAuthenticatedClient(session.access_token);
          const retry = await client
            .from('user_data_sync')
            .upsert({
              user_id: activeUserId,
              updated_at: new Date().toISOString(),
              materias: cleanMaterias,
              ciclo: cleanCiclo,
              simulados: [],
              revisoes: [],
              historico: [],
              planejamento_semanal: null,
              configuracoes: {}
            }, { onConflict: 'user_id' })
            .select('updated_at')
            .single();
          syncErr = retry.error;
          upsertData = retry.data;
        }
      }

      if (syncErr) {
        console.error('Falha ao atualizar user_data_sync na nuvem:', syncErr);
        isSyncingFromCloud.current = false;
        setIsSyncingCloud(false);
        const friendly = getFriendlySyncErrorMessage(syncErr);
        alert(`❌ Erro ao atualizar dados limpos na nuvem: ${friendly.friendly}`);
        throw new Error(`Erro ao atualizar user_data_sync: ${syncErr.message}`);
      }

      if (upsertData?.updated_at) {
        serverTimeMs = new Date(upsertData.updated_at).getTime();
        nowStr = new Date(serverTimeMs).toLocaleString('pt-BR');
      }
    }

    // Limpar configurações do localStorage
    localStorage.removeItem('superestrategico_planejamento_semanal');
    localStorage.removeItem('superestrategico_ia_diagnostico_recente');
    localStorage.removeItem('superestrategico_timer_segundos');
    localStorage.removeItem('superestrategico_timer_modo_regressivo');
    localStorage.removeItem('superestrategico_timer_hora_inicio');
    localStorage.removeItem('superestrategico_timer_hora_fim');
    localStorage.removeItem('superestrategico_timer_correct_list');
    localStorage.removeItem('superestrategico_timer_wrong_list');
    localStorage.removeItem('superestrategico_timer_limite_questoes');
    localStorage.removeItem('superestrategico_timer_modal_open');
    localStorage.removeItem('superestrategico_github_token');
    localStorage.removeItem('superestrategico_github_gist_id');
    localStorage.setItem('superestrategico_edital_ciclos_fechados', '0');
    window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
      detail: { edital_ciclos_fechados: 0 }
    }));

    // Atualizar dados de estudos no localStorage
    salvarMaterias(cleanMaterias);
    salvarCiclo(cleanCiclo);
    salvarSimulados([]);
    salvarRevisoes([]);
    salvarHistorico([]);

    localStorage.setItem('superestrategico_initialized', 'true');
    localStorage.setItem('superestrategico_last_sync_time_raw', serverTimeMs.toString());
    localStorage.setItem('superestrategico_last_sync_cloud_time', nowStr);
    localStorage.setItem('superestrategico_last_sync_time', nowStr);
    setLastSyncCloudTime(nowStr);
    window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));

    syncedLogIds.current.clear();
    localStorage.removeItem('superestrategico_synced_log_ids');

    // Atualizar React states e refs diretamente
    setMaterias(cleanMaterias);
    setCiclo(cleanCiclo);
    setSimulados([]);
    setRevisoes([]);
    setHistorico([]);

    materiasRef.current = cleanMaterias;
    cicloRef.current = cleanCiclo;
    simuladosRef.current = [];
    revisoesRef.current = [];
    historicoRef.current = [];

    // Prevenção de Ressurreição no Hub SSE Local (ACH-24 / ACH-F14): limpa servidor e empurra estado limpo com prioridade
    try {
      await fetch('/api/live-sync/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: activeUserId || 'default', senderDeviceId: deviceIdRef.current, resetAll: true })
      });
    } catch (e) {
      console.warn('Aviso ao chamar /api/live-sync/reset:', e);
    }
    await pushLiveSyncState('full', true);

    setIsSyncingCloud(false);
    setTimeout(() => {
      isSyncingFromCloud.current = false;
    }, 2500);

    // Toast de sucesso
    if (syncSuccessTimeoutRef.current) {
      clearTimeout(syncSuccessTimeoutRef.current);
    }
    setShowSyncSuccessToast(true);
    syncSuccessTimeoutRef.current = setTimeout(() => {
      setShowSyncSuccessToast(false);
    }, 3000);
  };

  // Reset apenas de dados de estudo (histórico, progresso, simulados, revisões, ciclo)
  const handleResetarDadosEstudo = async () => {
    const isUserLoggedIn = Boolean(userSession?.user?.id);
    let session: any = null;
    let activeUserId = userSession?.user?.id;

    if (isSupabaseConfigured && isUserLoggedIn) {
      session = await getValidSession();
      if (!session?.access_token || !session?.user?.id) {
        const { data: refreshed, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshed?.session?.access_token && refreshed?.session?.user?.id) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
        }
      }

      if (!session?.access_token || !session?.user?.id) {
        alert('⚠️ Sua sessão na nuvem expirou ou é inválida. Por favor, faça login novamente antes de resetar seus dados para que a nuvem também seja limpa com segurança.');
        throw new Error('Sua sessão na nuvem expirou ou é inválida. Por favor, faça login novamente antes de resetar.');
      }
    }

    isSyncingFromCloud.current = true;
    setIsSyncingCloud(true);

    let serverTimeMs = Date.now();
    let nowStr = new Date(serverTimeMs).toLocaleString('pt-BR');

    // Deep clone para evitar mutação direta das instâncias estáticas
    const cleanMaterias = JSON.parse(JSON.stringify(MATERIAS_PADRAO));
    const cleanCiclo = JSON.parse(JSON.stringify(CICLO_PADRAO));

    // Limpar listas temporárias de questões do cronômetro para evitar que sessões fantasmas sejam salvas
    localStorage.removeItem('superestrategico_timer_correct_list');
    localStorage.removeItem('superestrategico_timer_wrong_list');
    localStorage.removeItem('superestrategico_timer_segundos');
    localStorage.removeItem('superestrategico_timer_hora_inicio');
    localStorage.removeItem('superestrategico_timer_hora_fim');
    localStorage.removeItem('superestrategico_ia_diagnostico_recente');

    if (isSupabaseConfigured && session?.user?.id && session?.access_token) {
      activeUserId = session.user.id;
      let client = getAuthenticatedClient(session.access_token);

      // 1. Deletar todos os registros de historico_logs deste usuário
      let { error: delErr } = await client
        .from('historico_logs')
        .delete()
        .eq('user_id', activeUserId)
        .select('id');

      if (delErr && isAuthOrRlsError(delErr)) {
        console.warn('Erro de RLS/Auth ao deletar historico_logs no reset de estudo, tentando renovar sessão...');
        const { data: refreshed, error: refErr } = await supabase.auth.refreshSession();
        if (!refErr && refreshed?.session?.user?.id && refreshed?.session?.access_token) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
          client = getAuthenticatedClient(session.access_token);
          const retry = await client
            .from('historico_logs')
            .delete()
            .eq('user_id', activeUserId)
            .select('id');
          delErr = retry.error;
        }
      }

      if (delErr) {
        console.error('Falha ao deletar historico_logs na nuvem:', delErr);
        isSyncingFromCloud.current = false;
        setIsSyncingCloud(false);
        const friendly = getFriendlySyncErrorMessage(delErr);
        alert(`❌ Erro ao limpar histórico na nuvem: ${friendly.friendly}`);
        throw new Error(`Erro ao limpar historico_logs: ${delErr.message}`);
      }

      // Preservar planejamento_semanal e configurações do usuário (limpando timer questions)
      const planejamentoSemanalRaw = localStorage.getItem('superestrategico_planejamento_semanal');
      const planejamentoSemanal = planejamentoSemanalRaw ? JSON.parse(planejamentoSemanalRaw) : null;

      const configuracoes = {
        timer_segundos: 0,
        timer_modo_regressivo: localStorage.getItem('superestrategico_timer_modo_regressivo') === 'true',
        timer_hora_inicio: null,
        timer_hora_fim: null,
        timer_correct_list: [],
        timer_wrong_list: [],
        timer_limite_questoes: parseInt(localStorage.getItem('superestrategico_timer_limite_questoes') || '50', 10),
        timer_modal_open: false,
        ia_diagnostico_recente: null,
        github_token: localStorage.getItem('superestrategico_github_token') || '',
        github_gist_id: localStorage.getItem('superestrategico_github_gist_id') || '',
        user_gemini_api_key: localStorage.getItem('superestrategico_user_gemini_api_key') || '',
        gemini_token_logs: getLocalStorageItemJson('superestrategico_gemini_token_logs') || []
      };

      // 2. Upsert dados limpos na tabela user_data_sync
      let { data: upsertData, error: syncErr } = await client
        .from('user_data_sync')
        .upsert({
          user_id: activeUserId,
          updated_at: new Date().toISOString(),
          materias: cleanMaterias,
          ciclo: cleanCiclo,
          simulados: [],
          revisoes: [],
          historico: [],
          planejamento_semanal: planejamentoSemanal,
          configuracoes
        }, { onConflict: 'user_id' })
        .select('updated_at')
        .single();

      if (syncErr && isAuthOrRlsError(syncErr)) {
        console.warn('Erro de RLS/Auth ao atualizar user_data_sync no reset de estudo, tentando renovar sessão...');
        const { data: refreshed, error: refErr } = await supabase.auth.refreshSession();
        if (!refErr && refreshed?.session?.user?.id && refreshed?.session?.access_token) {
          session = refreshed.session;
          setUserSession(session);
          activeUserId = session.user.id;
          client = getAuthenticatedClient(session.access_token);
          const retry = await client
            .from('user_data_sync')
            .upsert({
              user_id: activeUserId,
              updated_at: new Date().toISOString(),
              materias: cleanMaterias,
              ciclo: cleanCiclo,
              simulados: [],
              revisoes: [],
              historico: [],
              planejamento_semanal: planejamentoSemanal,
              configuracoes
            }, { onConflict: 'user_id' })
            .select('updated_at')
            .single();
          syncErr = retry.error;
          upsertData = retry.data;
        }
      }

      if (syncErr) {
        console.error('Falha ao atualizar user_data_sync na nuvem:', syncErr);
        isSyncingFromCloud.current = false;
        setIsSyncingCloud(false);
        const friendly = getFriendlySyncErrorMessage(syncErr);
        alert(`❌ Erro ao atualizar dados limpos na nuvem: ${friendly.friendly}`);
        throw new Error(`Erro ao atualizar user_data_sync: ${syncErr.message}`);
      }

      if (upsertData?.updated_at) {
        serverTimeMs = new Date(upsertData.updated_at).getTime();
        nowStr = new Date(serverTimeMs).toLocaleString('pt-BR');
      }
    }

    // Atualizar dados de estudos no localStorage
    salvarMaterias(cleanMaterias);
    salvarCiclo(cleanCiclo);
    salvarSimulados([]);
    salvarRevisoes([]);
    salvarHistorico([]);
    localStorage.setItem('superestrategico_edital_ciclos_fechados', '0');
    window.dispatchEvent(new CustomEvent('superestrategico_dashboard_config_updated', {
      detail: { edital_ciclos_fechados: 0 }
    }));

    localStorage.setItem('superestrategico_initialized', 'true');
    localStorage.setItem('superestrategico_last_sync_time_raw', serverTimeMs.toString());
    localStorage.setItem('superestrategico_last_sync_cloud_time', nowStr);
    localStorage.setItem('superestrategico_last_sync_time', nowStr);
    setLastSyncCloudTime(nowStr);
    window.dispatchEvent(new Event('superestrategico_last_sync_cloud_time_updated'));

    syncedLogIds.current.clear();
    localStorage.removeItem('superestrategico_synced_log_ids');

    // Atualizar React states e refs diretamente
    setMaterias(cleanMaterias);
    setCiclo(cleanCiclo);
    setSimulados([]);
    setRevisoes([]);
    setHistorico([]);

    materiasRef.current = cleanMaterias;
    cicloRef.current = cleanCiclo;
    simuladosRef.current = [];
    revisoesRef.current = [];
    historicoRef.current = [];

    // Prevenção de Ressurreição no Hub SSE Local (ACH-24 / ACH-F14): limpa servidor e empurra estado limpo com prioridade
    try {
      await fetch('/api/live-sync/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: activeUserId || 'default', senderDeviceId: deviceIdRef.current, resetAll: true })
      });
    } catch (e) {
      console.warn('Aviso ao chamar /api/live-sync/reset:', e);
    }
    await pushLiveSyncState('full', true);

    setIsSyncingCloud(false);
    setTimeout(() => {
      isSyncingFromCloud.current = false;
    }, 2500);

    // Toast de confirmação visual
    if (syncSuccessTimeoutRef.current) {
      clearTimeout(syncSuccessTimeoutRef.current);
    }
    setShowSyncSuccessToast(true);
    syncSuccessTimeoutRef.current = setTimeout(() => {
      setShowSyncSuccessToast(false);
    }, 3000);
  };

  // Reset apenas de configurações do usuário (timer, GitHub, IA, etc.)
  const handleResetarConfiguracoes = () => {
    // Chaves de configuração a limpar
    const configKeys = [
      'superestrategico_timer_segundos',
      'superestrategico_timer_modo_regressivo',
      'superestrategico_timer_hora_inicio',
      'superestrategico_timer_hora_fim',
      'superestrategico_timer_correct_list',
      'superestrategico_timer_wrong_list',
      'superestrategico_timer_limite_questoes',
      'superestrategico_timer_modal_open',
      'superestrategico_ia_diagnostico_recente',
      'superestrategico_github_token',
      'superestrategico_github_gist_id',
    ];
    configKeys.forEach(k => localStorage.removeItem(k));

    // Se logado com sessão válida, atualiza configurações na nuvem com objeto vazio
    if (isSupabaseConfigured) {
      getValidSession().then((session) => {
        if (session?.access_token && session?.user?.id) {
          const client = getAuthenticatedClient(session.access_token);
          client
            .from('user_data_sync')
            .update({ configuracoes: {} })
            .eq('user_id', session.user.id)
            .then(({ error }) => {
              if (error) console.error('Erro ao limpar configurações na nuvem:', error);
            });
          sendDadosToCloud(session.user.id);
        }
      });
    }
  };


  // Importar backup completo de Dados e configurações
  const handleImportarBackupTotal = async (backup: any) => {
    const upgradedMaterias = ajustarEMesclarMaterias(backup.materias);
    materiasRef.current = upgradedMaterias;
    setMaterias(upgradedMaterias);
    salvarMaterias(upgradedMaterias);

    if (backup.ciclo) {
      const upgradedCiclo = ajustarEMesclarCiclo(backup.ciclo, upgradedMaterias);
      cicloRef.current = upgradedCiclo;
      setCiclo(upgradedCiclo);
      salvarCiclo(upgradedCiclo);
    }
    
    const importedSimulados = backup.simulados && Array.isArray(backup.simulados) ? backup.simulados : [];
    const normalizedSimulados = importedSimulados.map((s: any) => {
      if (s && s.desempenhoPorMateria && typeof s.desempenhoPorMateria === 'object') {
        const novoDesempenho: Record<string, any> = {};
        for (const [mId, val] of Object.entries(s.desempenhoPorMateria)) {
          const canonicalId = MATERIAS_ALIASES[mId] || mId;
          novoDesempenho[canonicalId] = val;
        }
        return { ...s, desempenhoPorMateria: novoDesempenho };
      }
      return s;
    });
    simuladosRef.current = normalizedSimulados;
    setSimulados(normalizedSimulados);
    salvarSimulados(normalizedSimulados);

    const importedRevisoes = backup.revisoes && Array.isArray(backup.revisoes) ? backup.revisoes : [];
    const normalizedRevisoes = importedRevisoes.map((r: any) => {
      if (r && r.materiaId && MATERIAS_ALIASES[r.materiaId]) {
        return { ...r, materiaId: MATERIAS_ALIASES[r.materiaId] };
      }
      return r;
    });
    revisoesRef.current = normalizedRevisoes;
    setRevisoes(normalizedRevisoes);
    salvarRevisoes(normalizedRevisoes);

    const rawHist = backup.historico || [];
    const mergedHist = rawHist.map((h: any) => {
      if (h && h.materiaId && MATERIAS_ALIASES[h.materiaId]) {
        return { ...h, materiaId: MATERIAS_ALIASES[h.materiaId] };
      }
      return h;
    });
    historicoRef.current = mergedHist;
    setHistorico(mergedHist);
    salvarHistorico(mergedHist);

    if (backup.planejamentoSemanal) {
      const ps = backup.planejamentoSemanal;
      if (ps && typeof ps === 'object') {
        if (!ps.diasAtivos || !Array.isArray(ps.diasAtivos) || ps.diasAtivos.length !== 7) {
          ps.diasAtivos = [true, true, true, true, true, true, false];
        }
        localStorage.setItem('superestrategico_planejamento_semanal', JSON.stringify(ps));
      }
    }

    if (backup.configuracoes) {
      aplicarConfiguracoesLocais(backup.configuracoes, 'full', undefined, true);
    }

    if (backup.redacoes && Array.isArray(backup.redacoes) && backup.redacoes.length > 0) {
      try {
        const localRedacoesRaw = localStorage.getItem('superestrategico_redacoes_historico');
        const localRedacoes = localRedacoesRaw ? JSON.parse(localRedacoesRaw) : [];
        const mapa = new Map();
        localRedacoes.forEach((r: any) => mapa.set(r.id, r));
        backup.redacoes.forEach((r: any) => mapa.set(r.id, r));
        const mesclado = Array.from(mapa.values());
        localStorage.setItem('superestrategico_redacoes_historico', JSON.stringify(mesclado));
        sincronizarRedacoesPendentes().catch(() => {});
      } catch (e) {
        console.warn('Aviso ao restaurar redações do backup:', e);
      }
    }

    // Carimbar timestamp atual antes de qualquer sync para evitar que a nuvem antiga sobrescreva o backup restaurado (SYNC-02)
    const nowMs = Date.now();
    localStorage.setItem('superestrategico_last_sync_time_raw', nowMs.toString());

    // Incrementar revisão e realizar push autoritativo ao Hub SSE antes de qualquer reload (ACH-24)
    lastLiveSyncRevisionRef.current += 1;
    await pushLiveSyncState('full', true);

    // Se estiver conectado à nuvem com sessão ativa, envia o backup restaurado proativamente antes do reload
    if (isSupabaseConfigured && userSessionRef.current?.user?.id) {
      try {
        await sendDadosToCloud(userSessionRef.current.user.id);
      } catch (err) {
        console.warn('Aviso ao enviar backup restaurado para a nuvem:', err);
      }
    }
  };

  const handleAuthSuccess = (session?: any) => {
    setShowAuthModal(false);
    if (session) {
      setUserSession(session);
      setSyncError(null);
      if (!isSyncingFromCloud.current) {
        syncDadosFromCloud(session.user.id, false, session);
      }
      fetchAndSetProfile(session.user.id, session.user.email, session.access_token);
    }
  };

  const renderSyncErrorToast = () => {
    if (!syncError) return null;
    return (
      <div
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2 px-4 sm:px-5 py-3 rounded-xl shadow-2xl border border-rose-500/40 bg-[#1a0a0a] text-rose-300 text-sm font-medium animate-fade-in-up w-[calc(100vw-2rem)] sm:w-auto max-w-md"
        style={{ boxShadow: '0 0 30px rgba(239,68,68,0.2)' }}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg shrink-0">⚠️</span>
            <span className="break-words leading-tight text-xs sm:text-sm">{syncError.friendly}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
            {(!userSession || syncError.friendly.toLowerCase().includes('login') || syncError.friendly.toLowerCase().includes('sessão') || syncError.friendly.toLowerCase().includes('autenticação') || syncError.friendly.toLowerCase().includes('permissão')) && (
              <button
                type="button"
                onClick={() => {
                  setSyncError(null);
                  setShowAuthModal(true);
                }}
                className="text-[10px] bg-[#C5A059] text-black font-bold px-2 py-1 rounded hover:bg-[#C5A059]/90 cursor-pointer uppercase transition-all"
              >
                Fazer Login
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const detailsEl = document.getElementById('technical-error-details');
                if (detailsEl) {
                  detailsEl.classList.toggle('hidden');
                }
              }}
              className="text-[10px] text-rose-400 hover:text-rose-200 underline cursor-pointer"
            >
              Detalhes
            </button>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="text-[10px] text-rose-400 hover:text-rose-200 font-bold uppercase cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
        <div
          id="technical-error-details"
          className="hidden mt-2 p-2 bg-black/40 border border-rose-950/60 rounded text-[10px] font-mono text-rose-400/80 break-all overflow-y-auto max-h-24"
        >
          {syncError.technical}
        </div>
      </div>
    );
  };

  // Se não houver sessão ativa, renderiza a landing page pública por padrão
  if (!userSession) {
    return (
      <>
        <Homepage 
          onLoginClick={() => setShowAuthModal(true)} 
          cmsContent={cmsContent}
        />
        {showAuthModal && (
          <SupabaseAuthModal
            onClose={() => setShowAuthModal(false)}
            onSuccess={handleAuthSuccess}
          />
        )}
        {renderSyncErrorToast()}
      </>
    );
  }

  // Se houver sessão mas o perfil do banco ainda está sendo carregado
  if (userSession && !userProfile) {
    return (
      <div className="min-h-screen bg-[#0C0E12] text-[#E2E8F0] flex flex-col items-center justify-center font-sans antialiased">
        <div className="space-y-4 text-center">
          <div className="w-12 h-12 rounded-full border-2 border-[#C5A059] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-[#94A3B8] font-mono tracking-widest uppercase animate-pulse">Carregando Perfil...</p>
        </div>
      </div>
    );
  }

  // Se a conta estiver banida ou congelada, bloqueia o acesso total ao painel do aluno
  if (userSession && userProfile && (userProfile.subscription_status === 'banido' || userProfile.subscription_status === 'congelado')) {
    return (
      <div className="min-h-screen bg-[#0C0E12] text-[#E2E8F0] flex flex-col items-center justify-center font-sans antialiased p-6">
        <div className="max-w-md w-full bg-[#0F172A] border border-[#1E293B] rounded-lg p-8 text-center space-y-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-rose-500" />
          <div className="mx-auto w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-500 animate-pulse">
            <ShieldAlert size={32} />
          </div>
          
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {userProfile.subscription_status === 'banido' ? 'Conta Banida / Suspensa' : 'Assinatura Congelada'}
          </h2>
          
          <p className="text-sm text-[#94A3B8] leading-relaxed">
            {userProfile.subscription_status === 'banido' 
              ? 'Esta conta foi suspensa por violar os termos de uso ou devido a pendências no faturamento de sua assinatura.' 
              : 'Sua assinatura está temporariamente congelada. Para reativar o acesso ao painel do aluno, atualize sua assinatura ou entre em contato com o administrador.'}
          </p>

          <div className="pt-4 flex flex-col gap-3">
            <button
              onClick={handleLogout}
              className="w-full py-3 bg-[#1E293B] hover:bg-[#1E293B]/80 text-white font-bold border border-[#2D3748] rounded text-sm tracking-wider uppercase transition-all"
            >
              Sair da Conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0C0E12] text-[#E2E8F0] flex flex-col font-sans antialiased w-full max-w-full overflow-x-clip" id="superestrategico-app-layout">
      
      {/* HEADER DE MARCA COMPREENSIVO (COMPACTO EM TELAS MOBILE PARA ACESSO AO CLOUD SYNC E MENU HAMBURGUER) */}
      <header className="block bg-[#0F172A] text-[#E2E8F0] border-b border-[#1E293B] shrink-0 sticky top-0 z-40 md:static" id="superestrategico-header-brand">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-2.5 md:py-4 flex flex-row justify-between items-center gap-2 sm:gap-4">
          
          {/* Logo Brand */}
          <div className="flex items-center space-x-2.5 sm:space-x-3.5 min-w-0" id="brand-logo-area">
            <div className="p-1.5 sm:p-2.5 bg-[#1E293B] border border-[#C5A059] text-[#C5A059] rounded flex items-center justify-center shadow-md shrink-0">
              <Shield size={18} className="sm:w-6 sm:h-6" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <h1 className="text-base sm:text-xl font-display font-bold tracking-wider leading-none text-[#C5A059] truncate">SuperEstrategico</h1>
                <span className="text-[8px] sm:text-[9px] bg-[#C5A059]/20 border border-[#C5A059]/30 text-[#C5A059] font-extrabold px-1.5 py-0.5 rounded tracking-widest uppercase font-mono shrink-0">
                  Estratégia Sync
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-[#64748B] uppercase tracking-wider sm:tracking-[0.25em] break-words font-sans mt-1">
                Controle de Estudos para Concursos • Ciclos e Revisões
              </p>
            </div>
          </div>

          {/* User Welcome and cloud sync actions */}
          <div className="flex items-center gap-2 sm:gap-3" id="brand-user-area">
            
            {/* Desktop Cloud & User Actions */}
            <div className="hidden md:flex items-center gap-3">
              {/* CLOUD SYNC STATUS — visível no header */}
              {isSupabaseConfigured && (
                userSession ? (
                  /* Logado: mostra email + status + botão de logout */
                  <div className="flex items-center gap-2 bg-[#1E293B]/60 border border-emerald-500/20 rounded px-2.5 py-1.5" id="cloud-status-logged">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 animate-pulse ${syncError ? 'bg-rose-400' : 'bg-emerald-400'}`} />
                    <div className="text-right">
                      <span className={`text-[9px] block font-mono uppercase tracking-wider ${syncError ? 'text-rose-400' : 'text-emerald-400'}`}>{syncError ? 'Sync Erro' : 'Nuvem Ativa'}</span>
                      <span className="text-[10px] text-[#94A3B8] font-mono truncate max-w-[190px] block" title={userSession.user?.email || ''}>{userSession.user?.email}</span>
                    </div>
                    <button
                      onClick={handleForcarSincronismoCloud}
                      disabled={isSyncingCloud}
                      className="p-1 text-[#C5A059] hover:text-[#C5A059]/80 hover:bg-[#C5A059]/10 rounded transition-all cursor-pointer disabled:opacity-50"
                      title={isSyncingCloud ? "Sincronizando com a Nuvem..." : "Sincronizar com a Nuvem agora"}
                    >
                      <RefreshCw size={12} className={isSyncingCloud ? "animate-spin" : ""} />
                    </button>
                    <button
                      onClick={handleLogout}
                      className="text-[9px] text-rose-400 hover:text-rose-300 font-mono ml-0.5 cursor-pointer p-1 hover:bg-rose-950/20 rounded transition-all"
                      title="Sair da conta"
                    >
                      <LogOut size={12} />
                    </button>
                  </div>
                ) : (
                  /* Deslogado: botão proeminente de login */
                  <button
                    onClick={() => setShowAuthModal(true)}
                    className="flex items-center gap-2 px-3 py-1.5 bg-[#C5A059]/10 border border-[#C5A059]/40 hover:bg-[#C5A059]/20 text-[#C5A059] rounded text-[11px] font-bold tracking-wide transition-all cursor-pointer font-mono"
                    id="btn-cloud-login"
                  >
                    <User size={13} />
                    Entrar na Nuvem
                  </button>
                )
              )}

              {/* Atalho Super Admin ao lado do card da nuvem */}
              {userSession && userProfile?.is_super_admin && (
                <button
                  onClick={() => setAbaAtiva('admin')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 border rounded text-[11px] font-bold font-mono tracking-wider transition-all cursor-pointer uppercase ${
                    abaAtiva === 'admin'
                      ? 'bg-red-950/40 border-red-500 text-red-400 shadow-md border-solid'
                      : 'bg-[#1E293B]/40 border-red-500/30 text-red-500 hover:text-red-400 hover:bg-[#1E293B]/80'
                  }`}
                  title="Painel de Controle Super Admin"
                >
                  <Shield size={12} />
                  Admin
                </button>
              )}

              <div className="text-right">
                {userProfile?.is_super_admin ? (
                  <>
                    <span className="text-[10px] text-red-400 tracking-widest uppercase block font-mono font-bold">Super Admin</span>
                    <span className="text-xs font-serif italic text-red-500">Controle Total do Sistema</span>
                  </>
                ) : (
                  <>
                    <span className="text-[10px] text-[#64748B] tracking-widest uppercase block font-mono">
                      {userProfile?.subscription_status === 'cancelado' ? 'Inativo / Cancelado' : 'Assinante Premium'}
                    </span>
                    <span className="text-xs font-serif italic text-[#C5A059]">
                      {userProfile?.subscription_status === 'renovado' ? 'Plano Gold Premium (Renovado)' : 'Plano SuperEstrategico Completo'}
                    </span>
                  </>
                )}
              </div>
              
              <div className="w-8 h-8 rounded-full border border-[#C5A059] bg-[#1E293B] text-[#C5A059] flex items-center justify-center font-serif text-xs font-semibold" title={userSession?.user?.email || ''}>
                {userSession ? userSession.user.email.substring(0, 2).toUpperCase() : 'SE'}
              </div>

              <button
                onClick={handleResetarGeral}
                className="text-[10px] text-[#94A3B8] hover:text-rose-400 bg-[#1E293B] hover:bg-[#1E293B]/80 border border-[#1E293B] px-2.5 rounded py-1.5 transition-colors flex items-center gap-1.5 font-sans cursor-pointer"
                title="Redefinir planilhas"
              >
                <LogOut size={11} className="text-[#C5A059]" /> Redefinir Planilha
              </button>
            </div>

            {/* Mobile Header: Cloud Quick Action + Hamburger Trigger */}
            <div className="flex md:hidden items-center gap-1.5">
              {isSupabaseConfigured && (
                userSession ? (
                  <button
                    type="button"
                    onClick={handleForcarSincronismoCloud}
                    disabled={isSyncingCloud}
                    className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center bg-[#1E293B] border border-[#2D3748] rounded text-[#94A3B8] active:scale-95 transition-all"
                    aria-label={isSyncingCloud ? "Sincronizando com a nuvem" : "Sincronizar com a nuvem"}
                    title={isSyncingCloud ? "Sincronizando..." : "Sincronizar"}
                  >
                    <RefreshCw size={15} className={isSyncingCloud ? "animate-spin text-[#C5A059]" : "text-[#C5A059]"} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="min-h-[44px] px-3 py-1.5 bg-[#C5A059]/10 border border-[#C5A059]/40 text-[#C5A059] rounded text-[11px] font-mono font-bold active:scale-95 flex items-center"
                  >
                    Entrar
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center bg-[#1E293B] hover:bg-[#2D3748] text-[#E2E8F0] border border-[#2D3748] rounded active:scale-95 transition-all cursor-pointer"
                aria-label="Abrir menu de opções"
                title="Menu"
              >
                <Menu size={18} />
              </button>
            </div>

          </div>

        </div>
      </header>

      {/* DRAWER LATERAL MOBILE (SLIDE-OVER MENU) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex justify-end" id="mobile-slide-drawer-root" role="dialog" aria-modal="true" aria-label="Menu de opções">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 240 }}
              className="relative w-[85%] max-w-sm h-full bg-[#0F172A] border-l border-[#1E293B] shadow-2xl p-5 flex flex-col justify-between overflow-y-auto safe-area-bottom z-10"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full border border-[#C5A059] bg-[#1E293B] text-[#C5A059] flex items-center justify-center font-serif text-xs font-semibold">
                      {userSession ? userSession.user.email.substring(0, 2).toUpperCase() : 'SE'}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block truncate max-w-[160px]">
                        {userSession ? userSession.user.email : 'Visitante Local'}
                      </span>
                      <span className="text-[10px] text-[#C5A059] font-mono uppercase">
                        {userProfile?.subscription_status === 'cancelado' ? 'Inativo' : 'Assinante Premium'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center rounded-lg text-slate-300 hover:text-white bg-[#1E293B] cursor-pointer"
                    aria-label="Fechar menu de opções"
                    title="Fechar menu"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Status da Nuvem */}
                {isSupabaseConfigured && (
                  <div className="bg-[#0C0E12] border border-[#1E293B] p-3 rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono text-[#94A3B8] uppercase">Sincronização Nuvem</span>
                      <span className={`w-2 h-2 rounded-full ${syncError ? 'bg-rose-400' : 'bg-emerald-400'} animate-pulse`} />
                    </div>
                    {userSession ? (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => { handleForcarSincronismoCloud(); setMobileMenuOpen(false); }}
                          disabled={isSyncingCloud}
                          className="flex-1 py-2 bg-[#1E293B] hover:bg-[#2D3748] text-xs font-mono font-bold text-white rounded border border-[#2D3748] flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <RefreshCw size={12} className={isSyncingCloud ? 'animate-spin text-[#C5A059]' : 'text-[#C5A059]'} />
                          Sincronizar Agora
                        </button>
                        <button
                          type="button"
                          onClick={() => { handleLogout(); setMobileMenuOpen(false); }}
                          className="px-3 py-2 bg-rose-950/30 hover:bg-rose-950/50 text-rose-400 border border-rose-900/40 rounded text-xs font-mono font-bold active:scale-95 cursor-pointer"
                          title="Sair"
                        >
                          <LogOut size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setShowAuthModal(true); setMobileMenuOpen(false); }}
                        className="w-full py-2 bg-[#C5A059] hover:bg-[#d6b26a] text-black font-mono font-bold text-xs rounded uppercase active:scale-95 cursor-pointer"
                      >
                        Entrar na Nuvem Supabase
                      </button>
                    )}
                  </div>
                )}

                {/* Super Admin se aplicável */}
                {userSession && userProfile?.is_super_admin && (
                  <button
                    type="button"
                    onClick={() => { setAbaAtiva('admin'); setMobileMenuOpen(false); }}
                    className="w-full py-2.5 px-3 bg-red-950/40 border border-red-500/40 rounded-lg text-red-400 font-mono font-bold text-xs flex items-center justify-between active:scale-95 cursor-pointer"
                  >
                    <span className="flex items-center gap-2"><Shield size={14} /> Painel Super Admin</span>
                    <ChevronRight size={14} />
                  </button>
                )}

                {/* Ações do Sistema */}
                <div className="pt-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748B] block mb-2">Aplicativo Mobile</span>
                  <button
                    type="button"
                    onClick={() => { setShowInstalarModal(true); setMobileMenuOpen(false); }}
                    className="w-full py-2.5 px-3 bg-[#C5A059]/15 hover:bg-[#C5A059]/25 text-[#C5A059] border border-[#C5A059]/30 rounded-lg text-xs font-bold flex items-center justify-between active:scale-95 cursor-pointer mb-2.5"
                  >
                    <span className="flex items-center gap-2">
                      <Smartphone size={15} /> Instalar no Celular (Tela Cheia)
                    </span>
                    <ChevronRight size={14} />
                  </button>

                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748B] block mb-2">Ações Rápidas</span>
                  <button
                    type="button"
                    onClick={() => { handleResetarGeral(); setMobileMenuOpen(false); }}
                    className="w-full py-2.5 px-3 bg-[#0C0E12] hover:bg-rose-950/20 text-[#94A3B8] hover:text-rose-400 border border-[#1E293B] rounded-lg text-xs font-sans flex items-center gap-2 active:scale-95 cursor-pointer"
                  >
                    <LogOut size={14} className="text-rose-400" /> Redefinir Planilha Padrão
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1E293B] text-center text-[10px] text-[#64748B] font-mono">
                TCU Auditor SuperEstratégico v2.0
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PAINEL DE NAVEGAÇÃO DE PÁGINAS (TABS) - VISÍVEL APENAS EM DESKTOP/TABLET (EM MOBILE USAMOS A BARRA INFERIOR EXCLUSIVA) */}
      <nav className="hidden md:block bg-[#0C0E12] border-b border-[#1E293B] sticky top-0 z-40 w-full" id="superestrategico-navigation-rail" aria-label="Navegação principal">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <div className="flex flex-nowrap items-center justify-between gap-1 py-1.5 w-full overflow-x-auto no-scrollbar scroll-smooth touch-pan-x" id="nav-group-scroll">
            
            <button
              onClick={() => setAbaAtiva('painel')}
              aria-current={abaAtiva === 'painel' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'painel' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Painel Geral"
            >
              Painel Geral
            </button>

            <button
              onClick={() => setAbaAtiva('ciclo')}
              aria-current={abaAtiva === 'ciclo' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'ciclo' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Ciclo de Estudo"
            >
              Ciclo de Estudo
            </button>

            <button
              onClick={() => setAbaAtiva('planejamento')}
              aria-current={abaAtiva === 'planejamento' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'planejamento' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Cronograma"
            >
              Cronograma
            </button>

            <button
              onClick={() => {
                setMateriaEditalAtivaId(undefined);
                setAbaAtiva('edital');
              }}
              aria-current={abaAtiva === 'edital' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'edital' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Material"
            >
              Material
            </button>

            <button
              onClick={() => setAbaAtiva('estatisticas')}
              aria-current={abaAtiva === 'estatisticas' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'estatisticas' ? 'border-[#C5A059] text-[#C5A059] bg-[#0F172A] shadow-sm' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Estatísticas"
            >
              Estatísticas
            </button>

            <button
              onClick={() => setAbaAtiva('jurisprudencia')}
              aria-current={abaAtiva === 'jurisprudencia' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'jurisprudencia' ? 'border-[#C5A059] text-[#C5A059] bg-[#0F172A] shadow-sm' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Jurisprudência TCU"
            >
              Jurisprudência TCU
            </button>

            <button
              onClick={() => setAbaAtiva('revisoes')}
              aria-current={abaAtiva === 'revisoes' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'revisoes' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Revisões Espaçadas"
            >
              Revisões Espaçadas
            </button>

            <button
              onClick={() => setAbaAtiva('simulados')}
              aria-current={abaAtiva === 'simulados' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'simulados' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Simulado"
            >
              Simulado
            </button>

            <button
              onClick={() => setAbaAtiva('coach')}
              aria-current={abaAtiva === 'coach' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'coach' ? 'border-[#C5A059] text-[#C5A059] bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="IA Tutor Coach"
            >
              IA Tutor Coach
            </button>

            <button
              onClick={() => setAbaAtiva('analise-edital')}
              aria-current={abaAtiva === 'analise-edital' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'analise-edital' ? 'border-[#C5A059] text-[#C5A059] bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Análise Edital IA"
            >
              Análise Edital IA
            </button>

            <button
              onClick={() => setAbaAtiva('redacao')}
              aria-current={abaAtiva === 'redacao' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'redacao' ? 'border-[#C5A059] text-[#C5A059] bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Redação IA"
            >
              Redação IA
            </button>

            <button
              onClick={() => setAbaAtiva('dados')}
              aria-current={abaAtiva === 'dados' ? 'page' : undefined}
              className={`flex-auto px-1.5 xl:px-2 py-2 rounded text-[10px] xl:text-[11px] font-bold tracking-normal xl:tracking-wide uppercase whitespace-nowrap text-center transition-all border-b-2 cursor-pointer active:scale-95 touch-manipulation min-h-[38px] lg:min-h-0 flex items-center justify-center ${abaAtiva === 'dados' ? 'border-[#C5A059] text-white bg-[#0F172A]' : 'border-transparent text-[#94A3B8] hover:text-[#C5A059]'}`}
              title="Dados & Backup"
            >
              Dados & Backup
            </button>

          </div>
        </div>
      </nav>

      {/* BARRA DE FOCO SINCRONIZADO AO VIVO (VISÍVEL EM OUTRAS ABAS QUANDO HÁ SESSÃO ATIVA NO CICLO / OUTRO DISPOSITIVO) */}
      {abaAtiva !== 'ciclo' &&
        (liveFocusSummary.rodando ||
          liveFocusSummary.segundos > 0 ||
          (liveFocusSummary.acertos + liveFocusSummary.erros) > 0 ||
          liveFocusSummary.modalOpen) &&
        (() => {
          const slotAtivo = ciclo?.itens?.[ciclo.itemAtualIndice] || ciclo?.itens?.[0];
          const matAtiva = materias.find(m => m.id === slotAtivo?.materiaId) || materias[0];
          const hrs = Math.floor(liveFocusSummary.segundos / 3600).toString().padStart(2, '0');
          const mins = Math.floor((liveFocusSummary.segundos % 3600) / 60).toString().padStart(2, '0');
          const secs = (liveFocusSummary.segundos % 60).toString().padStart(2, '0');
          const totalQ = liveFocusSummary.acertos + liveFocusSummary.erros;

          return (
            <div className="bg-[#0F172A] border-b border-[#C5A059]/30 px-3 sm:px-4 py-2 z-30" id="live-focus-top-bar">
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${liveFocusSummary.rodando ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
                  <span className="font-mono font-bold text-[#C5A059] uppercase tracking-wider text-[10px] truncate">
                    {liveFocusSummary.rodando ? 'Ciclo em Andamento' : 'Sessão Pausada'}
                  </span>
                  {matAtiva && (
                    <span className="bg-[#1E293B] border border-[#2D3748] text-white px-2 py-0.5 rounded font-mono text-[10px] sm:text-[11px] font-bold truncate">
                      {matAtiva.sigla} • {matAtiva.nome}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between w-full sm:w-auto flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-white bg-[#0C0E12] border border-[#1E293B] px-2.5 py-1 rounded text-xs shrink-0">
                    <Clock size={12} className="text-[#C5A059]" />
                    <span className="font-bold">{hrs}:{mins}:{secs}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleQuickToggleLiveTimerFromBar}
                    className={`px-2.5 py-1 rounded font-mono font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer active:scale-95 min-h-[32px] shrink-0 ${
                      liveFocusSummary.rodando
                        ? 'bg-amber-600/20 border border-amber-500/40 text-amber-300 hover:bg-amber-600/30'
                        : 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    }`}
                  >
                    {liveFocusSummary.rodando ? <><Pause size={11} /> Pausar</> : <><Play size={11} /> Retomar</>}
                  </button>

                  <div className="flex items-center gap-1.5 font-mono text-[10px] bg-[#0C0E12] border border-[#1E293B] px-2 py-1 rounded shrink-0">
                    <span className="text-white font-bold">{totalQ}Q</span>
                    <span className="text-emerald-400 font-bold">+{liveFocusSummary.acertos}</span>
                    <span className="text-rose-400 font-bold">-{liveFocusSummary.erros}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAbaAtiva('ciclo')}
                    className="px-2.5 py-1 bg-[#C5A059] hover:bg-[#d6b26a] text-[#0C0E12] font-mono font-bold text-[10px] uppercase tracking-wider rounded transition-all cursor-pointer active:scale-95 shrink-0 min-h-[32px]"
                  >
                    Ciclo →
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* CORPO DA PÁGINA COM RENDERIZAÇÃO ANIMADA */}
      <main className="flex-1 w-full max-w-7xl min-w-0 mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 pt-safe pb-safe-nav md:pb-8" id="superestrategico-content-viewport">
        <AnimatePresence mode="wait">
          <motion.div
            key={abaAtiva}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.18, ease: 'easeInOut' }}
            className="focus:outline-none w-full max-w-full min-w-0 overflow-x-hidden"
          >
            
            {/* RENDERIZAÇÃO SELETIVA DE ABAS */}
            {abaAtiva === 'painel' && materias.length > 0 && (
              <DashboardStats 
                materias={materias} 
                historico={historico} 
                simulados={simulados}
                redacoes={redacoesHistorico}
                onSelectMateria={handleNavegarParaMateriaEdital}
                inicialMostrarHistorico={historicoCompletoAberto}
                onToggleHistorico={(aberto) => navegarParaAba('painel', aberto, false)}
                inicialMostrarGuia={guiaAberto}
                onToggleGuia={(aberto) => navegarParaAba('painel', false, aberto)}
                onReiniciarCicloAulas={handleReiniciarCicloAulas}
                onEditarLog={handleEditarLog}
                onExcluirLog={handleExcluirLog}
                onLimparHistoricoMateria={handleLimparHistoricoMateria}
              />
            )}

            {abaAtiva === 'ciclo' && ciclo && materias.length > 0 && (
              <CicloEstudoSeccao
                materias={materias}
                ciclo={ciclo}
                historico={historico}
                simulados={simulados}
                redacoes={redacoesHistorico}
                onSalvarCiclo={handleSalvarCiclo}
                onAdicionarLog={handleAdicionarLogSessao}
                onAtualizarAula={handleAtualizarAula}
                onEditarLog={handleEditarLog}
                onExcluirLog={handleExcluirLog}
                onLimparHistoricoMateria={handleLimparHistoricoMateria}
              />
            )}

            {abaAtiva === 'planejamento' && materias.length > 0 && (
              <PlanejamentoSemanal
                materias={materias}
                ciclo={ciclo}
                historico={historico}
                simulados={simulados}
                redacoes={redacoesHistorico}
                onAtualizarAula={handleAtualizarAula}
                onAdicionarLog={handleAdicionarLogSessao}
                onSalvarCiclo={handleSalvarCiclo}
              />
            )}

            {abaAtiva === 'edital' && materias.length > 0 && (
              <CursosEstrategia
                materias={materias}
                onAtualizarAula={handleAtualizarAula}
                onAdicionarLog={handleAdicionarLogSessao}
                materiaInicialAbertaId={materiaEditalAtivaId}
                historico={historico}
                onSalvarMaterias={handleSalvarMaterias}
              />
            )}

            {abaAtiva === 'estatisticas' && materias.length > 0 && (
              <EstatisticasDesempenho
                materias={materias}
                historico={historico}
                simulados={simulados}
                redacoes={redacoesHistorico}
                onAtualizarAula={handleAtualizarAula}
                onAdicionarLog={handleAdicionarLogSessao}
                onSalvarMaterias={handleSalvarMaterias}
              />
            )}

            {abaAtiva === 'jurisprudencia' && (
              <JurisprudenciaTCU
                materias={materias}
                onAdicionarLog={handleAdicionarLogSessao}
              />
            )}

            {abaAtiva === 'revisoes' && materias.length > 0 && (
              <RevisoesEspacadas
                materias={materias}
                revisoes={revisoes}
                onSalvarRevisoes={handleSalvarRevisoes}
                onAdicionarLog={handleAdicionarLogSessao}
              />
            )}

            {abaAtiva === 'simulados' && materias.length > 0 && (
              <SimuladosBanca
                materias={materias}
                simulados={simulados}
                onSalvarSimulados={handleSalvarSimulados}
              />
            )}

            {abaAtiva === 'coach' && materias.length > 0 && (
              <IADiagnostico
                materias={materias}
                simulados={simulados}
                historico={historico}
                ciclo={ciclo}
                revisoes={revisoes}
                redacoes={redacoesHistorico}
                planejamentoSemanal={(() => {
                  try {
                    const raw = localStorage.getItem('superestrategico_planejamento_semanal');
                    return raw ? JSON.parse(raw) : null;
                  } catch { return null; }
                })()}
              />
            )}

            {abaAtiva === 'analise-edital' && (
              <AnalisadorEditalTab
                materias={materias}
                historico={historico}
                onImportarEditalCompleto={handleImportarEditalCompleto}
              />
            )}

            {abaAtiva === 'redacao' && (
              <CorrecaoRedacao materias={materias} />
            )}

            {abaAtiva === 'dados' && (
              <DadosEBackup
                materias={materias}
                ciclo={ciclo}
                simulados={simulados}
                revisoes={revisoes}
                historico={historico}
                onImportBackup={handleImportarBackupTotal}
                onResetGeral={handleResetarGeral}
                onSalvarMaterias={handleSalvarMaterias}
                userEmail={userSession?.user?.email}
                onOpenAuth={() => setShowAuthModal(true)}
                onLogout={handleLogout}
                onSyncCloud={handleForcarSincronismoCloud}
                isSyncingCloud={isSyncingCloud}
                lastSyncCloudTime={lastSyncCloudTime}
                onResetDadosEstudo={handleResetarDadosEstudo}
                onResetConfiguracoes={handleResetarConfiguracoes}
                isLoggedIn={!!userSession}
              />
            )}

            {abaAtiva === 'admin' && userProfile?.is_super_admin && (
              <SuperAdminDashboard currentAdminEmail={userSession?.user?.email} />
            )}

          </motion.div>
        </AnimatePresence>
      </main>

      {/* FOOTER */}
      <footer className="bg-[#0C0E12] border-t border-[#1E293B] text-[#64748B] py-8 text-center text-[10px] sm:text-xs shrink-0 font-sans" id="superestrategico-footer">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 space-y-2">
          <p className="font-serif italic text-[#C5A059] text-base font-semibold tracking-wide">Plataforma de Alta Performance para Alunos do Estratégia Concursos</p>
          <p className="font-normal text-[#94A3B8]">Desenvolvido com foco no material programático do Estratégia Concursos e metodologia de ciclos integrados com revisões científicas espaçadas.</p>
          <p className="font-mono text-[9px] text-[#64748B] mt-2">© 2026 TCU Auditor Planner - Conteúdo 100% persistido e criptografado localmente no navegador.</p>
        </div>
      </footer>

      {showAuthModal && (
        <SupabaseAuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={handleAuthSuccess}
        />
      )}

      {showInstalarModal && (
        <ModalInstalarPWA
          isOpen={showInstalarModal}
          onClose={() => setShowInstalarModal(false)}
        />
      )}

      {/* Toast de erro de sincronização */}
      {renderSyncErrorToast()}

      {/* Toast discreto de questão QConcursos recebida via SSE */}
      {qcToast && (
        <div
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-4 sm:left-6 z-[9998] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl shadow-2xl border border-[#38BDF8]/30 bg-[#0F172A]/95 backdrop-blur-md text-xs font-medium max-w-[calc(100vw-2rem)]"
          role="status"
          aria-live="polite"
        >
          <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${qcToast.resultado === 'ACERTO' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
            {qcToast.resultado}
          </span>
          <span className="text-white font-mono font-semibold">{qcToast.questionId}</span>
          {qcToast.materiaSigla && (
            <span className="text-[#C5A059] font-mono text-[10px]">{qcToast.materiaSigla}</span>
          )}
          <span className="text-[#94A3B8]">capturada via QConcursos</span>
          <button
            type="button"
            onClick={() => setQcToast(null)}
            className="text-[#64748B] hover:text-white font-bold text-xs cursor-pointer ml-1"
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>
      )}

      {/* Toast de sucesso de sincronização */}
      {showSyncSuccessToast && (
        <div
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 sm:right-6 z-[9999] flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border border-emerald-500/30 bg-[#0C1510]/95 backdrop-blur-md text-emerald-400 text-sm font-medium animate-editorial-node max-w-[calc(100vw-2rem)]"
          style={{ boxShadow: '0 0 20px rgba(16,185,129,0.15)' }}
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 shrink-0">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div className="flex flex-col pr-2">
            <span className="font-semibold text-white">Sincronizado!</span>
            <span className="text-[10px] text-emerald-400/80 text-left">Dados salvos na nuvem do Supabase</span>
          </div>
          <button
            type="button"
            onClick={() => setShowSyncSuccessToast(false)}
            className="text-emerald-500 hover:text-emerald-300 font-bold text-xs shrink-0 cursor-pointer ml-auto"
            aria-label="Fechar notificação"
          >
            ✕
          </button>
        </div>
      )}

      {/* BOTTOM NAVIGATION BAR NATIVA MOBILE (TELAS < 768px) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#0C0E12]/95 backdrop-blur-md border-t border-[#1E293B] md:hidden select-none safe-area-bottom" id="mobile-bottom-navigation-bar">
        <div className="grid grid-cols-5 h-14 items-center px-1">
          <button
            type="button"
            onClick={() => setAbaAtiva('painel')}
            className={`flex flex-col items-center justify-center h-full transition-all active:scale-95 cursor-pointer touch-manipulation px-0.5 ${
              abaAtiva === 'painel' ? 'text-[#C5A059]' : 'text-[#64748B] hover:text-white'
            }`}
          >
            <Home size={18} />
            <span className="text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full">Painel</span>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('ciclo')}
            className={`flex flex-col items-center justify-center h-full transition-all active:scale-95 cursor-pointer touch-manipulation px-0.5 ${
              abaAtiva === 'ciclo' ? 'text-[#C5A059]' : 'text-[#64748B] hover:text-white'
            }`}
          >
            <Clock size={18} />
            <span className="text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full">Ciclo</span>
          </button>

          <button
            type="button"
            onClick={() => setAbaAtiva('planejamento')}
            className={`flex flex-col items-center justify-center h-full transition-all active:scale-95 cursor-pointer touch-manipulation px-0.5 ${
              abaAtiva === 'planejamento' ? 'text-[#C5A059]' : 'text-[#64748B] hover:text-white'
            }`}
          >
            <Calendar size={18} />
            <span className="text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full">Crono</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMateriaEditalAtivaId(undefined);
              setAbaAtiva('edital');
            }}
            className={`flex flex-col items-center justify-center h-full transition-all active:scale-95 cursor-pointer touch-manipulation px-0.5 ${
              abaAtiva === 'edital' ? 'text-[#C5A059]' : 'text-[#64748B] hover:text-white'
            }`}
          >
            <BookOpen size={18} />
            <span className="text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full">Material</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMoreDrawerOpen(true)}
            className={`flex flex-col items-center justify-center h-full transition-all active:scale-95 cursor-pointer touch-manipulation px-0.5 ${
              ['estatisticas', 'jurisprudencia', 'revisoes', 'simulados', 'coach', 'analise-edital', 'redacao', 'dados', 'admin'].includes(abaAtiva)
                ? 'text-[#C5A059]'
                : 'text-[#64748B] hover:text-white'
            }`}
          >
            <MoreHorizontal size={18} />
            <span className="text-[8.5px] sm:text-[9px] font-mono mt-1 font-semibold uppercase tracking-tight truncate max-w-full">Mais</span>
          </button>
        </div>
      </nav>

      {/* BOTTOM SHEET MODAL "MAIS ABAS" (MOBILE) */}
      <AnimatePresence>
        {mobileMoreDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex items-end justify-center" id="mobile-more-bottom-sheet">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMoreDrawerOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 240 }}
              className="relative w-full max-h-[85dvh] bg-[#0F172A] border-t border-[#1E293B] rounded-t-2xl shadow-2xl p-4 flex flex-col overflow-y-auto safe-area-bottom z-10"
              role="dialog"
              aria-modal="true"
              aria-label="Todas as ferramentas e módulos"
            >
              <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
                <h3 className="text-sm font-display font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Compass size={16} className="text-[#C5A059]" />
                  Todas as Ferramentas & Módulos
                </h3>
                <button
                  type="button"
                  onClick={() => setMobileMoreDrawerOpen(false)}
                  className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center rounded-full text-slate-300 hover:text-white bg-[#1E293B] cursor-pointer touch-manipulation active:scale-95"
                  aria-label="Fechar menu"
                  title="Fechar menu"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Status da Nuvem no Mobile Bottom Sheet */}
              {isSupabaseConfigured && (
                <div className="mt-3 bg-[#0C0E12] border border-[#1E293B] p-3 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${syncError ? 'bg-rose-400' : 'bg-emerald-400'} animate-pulse`} />
                      <span className="text-[10px] font-mono text-slate-300 uppercase font-bold">
                        {userSession ? 'Nuvem Conectada' : 'Modo Offline / Local'}
                      </span>
                    </div>
                    {userSession && (
                      <span className="text-[10px] text-[#C5A059] font-mono truncate max-w-[150px]">
                        {userSession.user?.email}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {userSession ? (
                      <>
                        <button
                          type="button"
                          onClick={() => { handleForcarSincronismoCloud(); }}
                          disabled={isSyncingCloud}
                          className="flex-1 py-2 bg-[#1E293B] hover:bg-[#2D3748] text-xs font-mono font-bold text-white rounded-lg border border-[#2D3748] flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <RefreshCw size={12} className={isSyncingCloud ? 'animate-spin text-[#C5A059]' : 'text-[#C5A059]'} />
                          {isSyncingCloud ? 'Sincronizando...' : 'Sincronizar Nuvem'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { handleLogout(); setMobileMoreDrawerOpen(false); }}
                          className="px-3 py-2 bg-rose-950/30 hover:bg-rose-950/50 text-rose-400 border border-rose-900/40 rounded-lg text-xs font-mono font-bold active:scale-95 cursor-pointer"
                          title="Sair da Conta"
                        >
                          <LogOut size={13} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setShowAuthModal(true); setMobileMoreDrawerOpen(false); }}
                        className="w-full py-2 bg-[#C5A059] hover:bg-[#d6b26a] text-black font-mono font-bold text-xs rounded-lg uppercase active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <User size={13} /> Entrar na Nuvem Supabase
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Botão Super Admin no Mobile (se aplicável) */}
              {userSession && userProfile?.is_super_admin && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => { setAbaAtiva('admin'); setMobileMoreDrawerOpen(false); }}
                    className="w-full py-2 px-3 bg-red-950/40 border border-red-500/40 rounded-xl text-red-400 font-mono font-bold text-xs flex items-center justify-between active:scale-95 cursor-pointer"
                  >
                    <span className="flex items-center gap-2"><Shield size={14} /> Painel Super Admin</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 py-4">
                {[
                  { id: 'estatisticas', label: 'Estatísticas', desc: 'Desempenho & Gráficos', icon: BarChart3, color: 'text-amber-400' },
                  { id: 'jurisprudencia', label: 'Jurisprudência TCU', desc: 'Acórdãos & Súmulas', icon: Scale, color: 'text-sky-400' },
                  { id: 'revisoes', label: 'Revisões Espaçadas', desc: 'Algoritmo Ebbinghaus', icon: Award, color: 'text-emerald-400' },
                  { id: 'simulados', label: 'Simulado', desc: 'Provas FGV/Cebraspe', icon: CheckCircle, color: 'text-purple-400' },
                  { id: 'coach', label: 'IA Tutor Coach', desc: 'Diagnóstico & Metas', icon: Sparkles, color: 'text-[#C5A059]' },
                  { id: 'analise-edital', label: 'Análise Edital IA', desc: 'Auditoria de Peso', icon: FileSearch, color: 'text-teal-400' },
                  { id: 'redacao', label: 'Redação IA', desc: 'Dissecador de Peças', icon: FileText, color: 'text-rose-400' },
                  { id: 'dados', label: 'Dados & Backup', desc: 'Exportar & Sincronizar', icon: Database, color: 'text-slate-400' },
                ].map(item => {
                  const Icon = item.icon;
                  const isSelected = abaAtiva === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setAbaAtiva(item.id as any);
                        setMobileMoreDrawerOpen(false);
                      }}
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all active:scale-95 cursor-pointer touch-manipulation min-h-[72px] ${
                        isSelected
                          ? 'bg-[#1E293B] border-[#C5A059] shadow-md shadow-[#C5A059]/10'
                          : 'bg-[#0C0E12] border-[#1E293B] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon size={18} className={item.color} />
                        {isSelected && <span className="w-2 h-2 rounded-full bg-[#C5A059]" />}
                      </div>
                      <div className="mt-2">
                        <span className="text-xs font-bold text-white block leading-tight">{item.label}</span>
                        <span className="text-[10px] text-[#64748B] block mt-0.5">{item.desc}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Botão de Instalar PWA no Celular */}
              <div className="pt-2 border-t border-[#1E293B]">
                <button
                  type="button"
                  onClick={() => { setShowInstalarModal(true); setMobileMoreDrawerOpen(false); }}
                  className="w-full p-3 bg-gradient-to-r from-[#C5A059]/15 to-[#C5A059]/5 hover:from-[#C5A059]/25 hover:to-[#C5A059]/15 border border-[#C5A059]/30 rounded-xl text-left flex items-center justify-between active:scale-95 cursor-pointer touch-manipulation"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#C5A059]/20 flex items-center justify-center text-[#C5A059] shrink-0">
                      <Smartphone size={16} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white block">Instalar App no Celular</span>
                      <span className="text-[10px] text-[#C5A059]">Abrir em tela cheia sem barras do navegador</span>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-[#C5A059]" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
