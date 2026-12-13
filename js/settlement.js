// Historical participants are immutable. New members may join future expenses.
// Legacy groups use names; snapshot those names once before editing the group.
function validateNames(names) {
  if (
    names.length < 2 ||
    names.some((n) => typeof n !== 'string' || !n.trim()) ||
    new Set(names.map((n) => n.trim().toLowerCase())).size !== names.length
  )
    throw new Error('Enter at least two distinct participant names');
}
export function membersFor(names, previous) {
  validateNames(names);
  if (previous?.expenses.length && previous.participants.some((name) => !names.includes(name)))
    throw new Error('Existing participants cannot be renamed or removed while expenses reference them');
  return names.map(
    (name) => previous?.members.find((m) => m.name === name) || { name, id: crypto.randomUUID() },
  );
}
export function units(currency) {
  return currency === 'JPY' ? 1 : 100;
}
function minor(value, scale) {
  const result = Math.round(value * scale);
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    !Number.isSafeInteger(result) ||
    Math.abs(value * scale - result) > 1e-6
  )
    throw new Error('Invalid amount for this currency');
  return result;
}
export function snapshot(expense, members, currency) {
  const scale = units(currency),
    total = minor(expense.amount, scale);
  const payer = members.find((m) => m.name === expense.paidBy);
  if (!payer || !total || !['equal', 'custom'].includes(expense.splitType))
    throw new Error('Invalid payer, amount or split type');
  const shares = members.map(({ id, name }, i) => ({
    id,
    amount:
      expense.splitType === 'custom'
        ? minor(expense.splits?.[name], scale)
        : Math.floor(total / members.length) + Number(i < total % members.length),
  }));
  if (shares.reduce((sum, s) => sum + s.amount, 0) !== total)
    throw new Error('Shares must match the expense total exactly');
  return { payerId: payer.id, shares };
}
export function participantsFor(group, expense) {
  if (!expense.shares) return group.members;
  const members = expense.shares.map((s) => group.members.find((m) => m.id === s.id));
  if (!members.length || members.includes(undefined) || new Set(members).size !== members.length)
    throw new Error('Invalid historical participants');
  return members;
}
export function prepareGroup(group) {
  if (!Array.isArray(group.participants) || !Array.isArray(group.expenses))
    throw new Error('Missing group members or expenses');
  const names = group.participants;
  validateNames(names);
  group.members ??= membersFor(names);
  if (
    !Array.isArray(group.members) ||
    group.members.length !== names.length ||
    new Set(group.members.map((m) => m.id)).size !== names.length ||
    group.members.some((m, i) => m.name !== names[i] || typeof m.id !== 'string' || !m.id)
  )
    throw new Error('Invalid group members');
  const ids = new Set();
  for (const expense of group.expenses) {
    if (typeof expense.id !== 'string' || !expense.id || ids.has(expense.id))
      throw new Error('Missing or duplicate expense ID');
    ids.add(expense.id);
    const expected = snapshot(expense, participantsFor(group, expense), group.currency);
    if (
      expense.shares !== undefined &&
      (expense.payerId !== expected.payerId ||
        expense.shares.some((share, i) => share.amount !== expected.shares[i].amount))
    )
      throw new Error('Inconsistent expense allocation');
    Object.assign(expense, expected);
  }
  return group;
}
export function settlement(group, expenses = group.expenses) {
  const rows = new Map(group.members.map((m) => [m.id, { name: m.name, paid: 0, owed: 0, balance: 0 }]));
  for (const expense of expenses) {
    for (const share of expense.shares) {
      rows.get(expense.payerId).paid += share.amount;
      rows.get(share.id).owed += share.amount;
    }
  }
  for (const row of rows.values()) row.balance = row.paid - row.owed;
  return [...rows.values()];
}
