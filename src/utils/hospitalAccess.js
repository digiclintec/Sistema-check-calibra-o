/**
 * Utilitários compartilhados para gerenciar permissões e transferência de usuários entre hospitais.
 */

/**
 * Alterna um ID de hospital na lista de permissões.
 * - Clicar em 'all' quando já está ativo desmarca 'all' (selecionando o primeiro hospital para facilitar).
 * - Clicar em um hospital específico quando 'all' está ativo restringe imediatamente para aquele hospital.
 * - Permite desmarcar livremente todos os itens para validação no salvamento sem voltar silenciosamente para 'all'.
 */
export function toggleHospitalAccessSelection(currentIds = [], targetHospId, hospitals = []) {
  const list = Array.isArray(currentIds) ? currentIds : [];

  if (targetHospId === 'all') {
    if (list.includes('all')) {
      const firstHosp = hospitals?.[0]?.id;
      return firstHosp ? [firstHosp] : [];
    }
    return ['all'];
  }

  if (list.includes('all')) {
    return [targetHospId];
  }

  const next = list.filter(id => id !== 'all');
  if (next.includes(targetHospId)) {
    return next.filter(id => id !== targetHospId);
  }
  return [...next, targetHospId];
}

/**
 * Normaliza a lista de hospitalIds de um objeto usuário.
 */
export function getUserHospitalIds(user) {
  if (!user) return ['all'];
  if (Array.isArray(user.hospitalIds) && user.hospitalIds.length > 0) {
    return user.hospitalIds;
  }
  return [user.hospitalId || 'all'];
}
