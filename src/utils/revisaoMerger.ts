import { RevisaoEspacada } from '../types';

/**
 * Mescla listas de revisões espaçadas preservando:
 * 1. Todos os registros únicos por `id` (sem perder revisões criadas offline em nenhum dispositivo).
 * 2. Em caso de conflito de `id`:
 *    - `concluida: true` sempre vence `concluida: false`.
 *    - Maior `etapa` vence.
 *    - Timestamp mais recente no último item de `historico` (ou maior quantidade de entradas em `historico`) vence.
 */
export function mesclarRevisoes(
  remoteRevisoes: RevisaoEspacada[] | any[] = [],
  localRevisoes: RevisaoEspacada[] | any[] = []
): RevisaoEspacada[] {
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
    const localLastTs =
      localHistLen > 0 ? new Date(local.historico[localHistLen - 1]?.data || 0).getTime() || 0 : 0;
    const remoteLastTs =
      remoteHistLen > 0 ? new Date(remote.historico[remoteHistLen - 1]?.data || 0).getTime() || 0 : 0;

    const preferLocal =
      (Boolean(local.concluida) && !Boolean(remote.concluida)) ||
      (Boolean(local.concluida) === Boolean(remote.concluida) &&
        (local.etapa || 0) > (remote.etapa || 0)) ||
      (Boolean(local.concluida) === Boolean(remote.concluida) &&
        (local.etapa || 0) === (remote.etapa || 0) &&
        (localLastTs > remoteLastTs ||
          (localLastTs === remoteLastTs && localHistLen > remoteHistLen)));

    if (preferLocal) {
      mergedRevisoesMap.set(local.id, local);
    }
  });

  return Array.from(mergedRevisoesMap.values());
}
