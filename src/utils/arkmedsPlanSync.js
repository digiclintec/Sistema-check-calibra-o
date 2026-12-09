/**
 * Chama o backend para espelhar 100% um plano local com a lista atual do Arkmeds:
 * adiciona equipamentos novos, remove os excluídos do plano no Arkmeds
 * e preserva todos os bipes/checagens locais.
 */
export async function syncLocalPlanWithArkmeds({
  hospitalId,
  localPlanId,
  arkmedsPlanId,
  removeMissing = true
}) {
  const res = await fetch('/api/arkmeds/plans/sync-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      hospitalId,
      localPlanId,
      arkmedsPlanId,
      removeMissing
    })
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Erro ao sincronizar plano com o Arkmeds.');
  }
  return data;
}
