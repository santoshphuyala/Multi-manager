import { db } from './db.js';
import {
  closeModal,
  confirmAction,
  createDateInput,
  escapeHTML,
  formatCurrency,
  formatDate,
  generateId,
  openModal,
  showToast,
} from './utils.js';
import { membersFor, participantsFor, prepareGroup, settlement, snapshot, units } from './settlement.js';
import { todayISO } from './calendar.js';
// Enhanced Expense Splitter Module with Groups and Advanced Features

// ==================== LOAD EXPENSE GROUPS ====================
export async function loadExpenses() {
  const groups = await db.getAll('expenseGroups');
  const container = document.getElementById('expenseList');

  if (groups.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">💰</div>
        <p>No expense groups yet</p>
        <p style="font-size: 0.875rem; color: var(--text-secondary);">Create a group for trips, outings, or shared activities</p>
        <button data-click="showAddExpenseGroup" class="btn btn-primary">+ Create Expense Group</button>
      </div>
    `;
    return;
  }

  container.innerHTML = groups
    .map((group) => {
      // Ensure arrays exist
      const participants = group.participants || [];
      const expenses = group.expenses || [];

      const totalExpenses = expenses.length;
      const totalAmount = expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
      const dateRange =
        group.startDate && group.endDate
          ? `${formatDate(group.startDate)} - ${formatDate(group.endDate)}`
          : 'No dates set';

      return `
      <div class="item-card expense-group-card">
        <div class="item-header">
          <div>
            <h3 class="item-title">${escapeHTML(group.name)}</h3>
            <p style="color: var(--text-secondary); font-size: 0.875rem; margin: 0.25rem 0;">
              ${escapeHTML(participants.length)} participants • ${escapeHTML(totalExpenses)} expenses
            </p>
          </div>
          <div class="item-actions">
            <button class="icon-btn" data-click="viewGroupSummary" data-arg0="${escapeHTML(group.id)}" title="View Summary">📊</button>
            <button class="icon-btn" data-click="addExpenseToGroup" data-arg0="${escapeHTML(group.id)}" title="Add Expense">➕</button>
            <button class="icon-btn" data-click="editExpenseGroup" data-arg0="${escapeHTML(group.id)}" title="Edit Group">✏️</button>
            <button class="icon-btn" data-click="deleteExpenseGroup" data-arg0="${escapeHTML(group.id)}" title="Delete">🗑️</button>
          </div>
        </div>
        <div class="item-details">
          <div class="item-detail"><strong>Period:</strong> ${escapeHTML(dateRange)}</div>
          <div class="item-detail"><strong>Total Amount:</strong> ${escapeHTML(formatCurrency(totalAmount, group.currency || 'NRs'))}</div>
          <div class="item-detail"><strong>Participants:</strong> ${escapeHTML(participants.join(', ') || 'None')}</div>
          ${group.description ? `<div class="item-detail"><strong>Description:</strong> ${escapeHTML(group.description)}</div>` : ''}
          <div class="item-detail">
            <span class="item-badge ${group.settled ? 'badge-active' : 'badge-warning'}">
              ${group.settled ? '✓ Settled' : '⏳ Pending'}
            </span>
          </div>
        </div>
        <div style="margin-top: 1rem;">
          <button data-click="viewGroupDetails" data-arg0="${escapeHTML(group.id)}" class="btn btn-secondary" style="width: 100%;">
            View Details & Add Expenses
          </button>
        </div>
      </div>
    `;
    })
    .join('');
}

// ==================== CREATE EXPENSE GROUP ====================
export function showAddExpenseGroup() {
  const form = `
    <form data-submit="saveExpenseGroup" data-arg0="event">
      <div class="form-group">
        <label for="groupName">Group Name *</label>
        <input type="text" id="groupName" placeholder="e.g., Pokhara Trip, Dinner with Friends" required>
      </div>
      <div class="form-group">
        <label for="groupDescription">Description</label>
        <textarea id="groupDescription" placeholder="Purpose or details about this expense group"></textarea>
      </div>
      <div class="form-group">
        <label for="groupCurrency">Currency</label>
        <select id="groupCurrency">
          <option value="NRs">NRs - Nepalese Rupee</option>
          <option value="USD">USD - US Dollar</option>
          <option value="EUR">EUR - Euro</option>
          <option value="GBP">GBP - British Pound</option>
          <option value="INR">INR - Indian Rupee</option>
          <option value="JPY">JPY - Japanese Yen</option>
        </select>
      </div>
      ${createDateInput('groupStartDate', 'Start Date *')}
      ${createDateInput('groupEndDate', 'End Date *')}
      <div class="form-group">
        <label>Participants (Friends) *</label>
        <div id="participantsList" class="participant-list">
          <div class="participant-item">
            <input type="text" placeholder="Participant Name" class="participant-name" required>
            <button type="button" data-click="removeGroupParticipant" data-arg0="this" class="btn btn-danger">−</button>
          </div>
        </div>
        <button type="button" data-click="addGroupParticipant" class="btn btn-secondary">+ Add Participant</button>
        <small style="color: var(--text-secondary);">Add all friends who will be part of this expense group</small>
      </div>
      <div class="form-actions">
        <button type="button" data-click="closeModal" class="btn btn-secondary">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Group</button>
      </div>
    </form>
  `;

  openModal('Create Expense Group', form);
}

export function addGroupParticipant() {
  const list = document.getElementById('participantsList');
  const item = document.createElement('div');
  item.className = 'participant-item';
  item.innerHTML = `
    <input type="text" placeholder="Participant Name" class="participant-name" required>
    <button type="button" data-click="removeGroupParticipant" data-arg0="this" class="btn btn-danger">−</button>
  `;
  list.appendChild(item);
}

export function removeGroupParticipant(btn) {
  if (document.querySelectorAll('.participant-item').length > 1) {
    btn.parentElement.remove();
  } else {
    showToast('At least one participant is required');
  }
}

export async function saveExpenseGroup(event) {
  event.preventDefault();

  const participantItems = document.querySelectorAll('.participant-name');
  const participants = Array.from(participantItems)
    .map((input) => input.value.trim())
    .filter((name) => name !== '');

  if (participants.length < 2) {
    showToast('Add at least 2 participants');
    return;
  }

  const startDate = document.getElementById('groupStartDate').value;
  const endDate = document.getElementById('groupEndDate').value;

  if (new Date(endDate) < new Date(startDate)) {
    showToast('End date must be after start date');
    return;
  }

  const group = {
    name: document.getElementById('groupName').value,
    description: document.getElementById('groupDescription').value,
    currency: document.getElementById('groupCurrency').value,
    startDate: startDate,
    endDate: endDate,
    participants: participants,
    expenses: [],
    settled: false,
  };

  const id = document.getElementById('groupId')?.value;

  try {
    if (id) {
      group.id = parseInt(id);
      const oldGroup = await db.get('expenseGroups', group.id);
      prepareGroup(oldGroup);
      if (oldGroup.expenses.length && group.currency !== oldGroup.currency)
        throw new Error('Cannot change currency with existing expenses');
      group.expenses = oldGroup.expenses;
      group.members = membersFor(participants, oldGroup);
      group.settled = oldGroup.settled;
      await db.update('expenseGroups', group);
      showToast('Group updated successfully!');
    } else {
      await db.add('expenseGroups', prepareGroup(group));
      showToast('Expense group created successfully!');
    }

    closeModal();
    loadExpenses();
  } catch (error) {
    showToast('Error saving group: ' + error.message);
  }
}

// ==================== VIEW GROUP DETAILS ====================
export async function viewGroupDetails(groupId) {
  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  prepareGroup(group);
  const participants = group.participants || [];
  const expenses = group.expenses || [];

  // Group expenses by date
  const expensesByDate = Object.create(null);
  expenses.forEach((exp) => {
    if (!expensesByDate[exp.date]) {
      expensesByDate[exp.date] = [];
    }
    expensesByDate[exp.date].push(exp);
  });

  const sortedDates = Object.keys(expensesByDate).sort();

  let content = `
    <div class="expense-group-details">
      <div style="margin-bottom: 1rem;">
        <h3>${escapeHTML(group.name)}</h3>
        <p style="color: var(--text-secondary);">${escapeHTML(group.description || '')}</p>
        <p><strong>Period:</strong> ${escapeHTML(formatDate(group.startDate))} - ${escapeHTML(formatDate(group.endDate))}</p>
        <p><strong>Participants:</strong> ${escapeHTML(participants.join(', ') || 'None')}</p>
      </div>

      <!-- EXPORT BUTTONS -->
      <div class="export-buttons" style="display: flex; gap: 0.5rem; margin-bottom: 1rem; flex-wrap: wrap;">
        <button data-click="exportExpenseGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="xlsx" class="btn btn-success" style="flex: 1;">
          📊 Export Excel Report
        </button>
        <button data-click="exportExpenseGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="csv" class="btn btn-secondary" style="flex: 1;">
          📄 Export CSV
        </button>
        <button data-click="exportExpenseGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="json" class="btn btn-secondary" style="flex: 1;">
          📋 Export JSON
        </button>
      </div>

      <button data-click="addExpenseToGroup" data-arg0="${escapeHTML(groupId)}" class="btn btn-primary" style="width: 100%; margin-bottom: 1rem;">
        ➕ Add New Expense
      </button>

      <div class="expense-tabs">
        <button class="expense-tab active" data-click="switchExpenseTab" data-arg0="event" data-arg1="expenses">Expenses</button>
        <button class="expense-tab" data-click="switchExpenseTab" data-arg0="event" data-arg1="summary">Settlement Summary</button>
      </div>

      <div id="expensesTab" class="expense-tab-content active">
  `;

  if (sortedDates.length === 0) {
    content +=
      '<p style="text-align: center; padding: 2rem; color: var(--text-secondary);">No expenses added yet</p>';
  } else {
    sortedDates.forEach((date) => {
      const dayExpenses = expensesByDate[date];
      const dayTotal = dayExpenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);

      content += `
        <div class="day-expenses">
          <div class="day-header">
            <h4>${escapeHTML(formatDate(date))}</h4>
            <span class="day-total">${escapeHTML(formatCurrency(dayTotal, group.currency || 'NRs'))}</span>
          </div>
      `;

      dayExpenses.forEach((exp) => {
        content += `
          <div class="expense-item">
            <div class="expense-item-header">
              <strong>${escapeHTML(exp.description)}</strong>
              <span>${escapeHTML(formatCurrency(exp.amount || 0, group.currency || 'NRs'))}</span>
            </div>
            <div class="expense-item-details">
              <small>Paid by: <strong>${escapeHTML(exp.paidBy)}</strong></small>
              <small>Split: ${exp.splitType === 'equal' ? 'Equal' : 'Custom'}</small>
              <div class="expense-item-actions">
                <button class="icon-btn-small" data-click="viewExpenseInGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="${escapeHTML(exp.id)}" title="View">👁️</button>
                <button class="icon-btn-small" data-click="editExpenseInGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="${escapeHTML(exp.id)}" title="Edit">✏️</button>
                <button class="icon-btn-small" data-click="deleteExpenseFromGroup" data-arg0="${escapeHTML(groupId)}" data-arg1="${escapeHTML(exp.id)}" title="Delete">🗑️</button>
              </div>
            </div>
          </div>
        `;
      });

      // Day settlement
      const daySettlement = calculateDaySettlement(group, dayExpenses);
      if (daySettlement.length > 0) {
        content += `
          <div class="day-settlement">
            <strong>Day Settlement:</strong>
            ${daySettlement.map((s) => `<div>${escapeHTML(s)}</div>`).join('')}
          </div>
        `;
      }

      content += '</div>';
    });
  }

  content += `
      </div>

      <div id="summaryTab" class="expense-tab-content">
        ${generateSettlementSummary(group)}
      </div>
    </div>
  `;

  openModal(`${group.name} - Details`, content);
}

// Calculate settlement for a single day
export function calculateDaySettlement(group, expenses) {
  const currency = group.currency;
  const balances = Object.fromEntries(settlement(group, expenses).map((row) => [row.name, row.balance]));
  // Generate settlement instructions
  const settlements = [];
  const debtors = [];
  const creditors = [];

  Object.entries(balances).forEach(([person, balance]) => {
    if (balance < 0) {
      debtors.push({ person, amount: Math.abs(balance) });
    } else if (balance > 0) {
      creditors.push({ person, amount: balance });
    }
  });

  // Simplify settlements
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debt = debtors[i].amount;
    const credit = creditors[j].amount;
    const settleAmount = Math.min(debt, credit);

    settlements.push(
      `${debtors[i].person} pays ${formatCurrency(settleAmount / units(currency), currency)} to ${creditors[j].person}`,
    );

    debtors[i].amount -= settleAmount;
    creditors[j].amount -= settleAmount;

    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }

  return settlements;
}

// Generate overall settlement summary
export function generateSettlementSummary(group) {
  const expenses = group.expenses || [];

  if (expenses.length === 0) {
    return '<p style="text-align: center; padding: 2rem;">No expenses to settle</p>';
  }

  prepareGroup(group);
  const rows = settlement(group);
  const scale = units(group.currency);
  let summary = `
    <div class="settlement-summary">
      <h4>Individual Summary</h4>
      <table class="settlement-table">
        <thead>
          <tr>
            <th>Participant</th>
            <th>Total Paid</th>
            <th>Total Owed</th>
            <th>Balance</th>
          </tr>
        </thead>
        <tbody>
  `;

  rows.forEach(({ name: person, balance, paid, owed }) => {
    const balanceClass = balance > 0 ? 'positive' : balance < 0 ? 'negative' : 'zero';
    summary += `
      <tr>
        <td><strong>${escapeHTML(person)}</strong></td>
        <td>${escapeHTML(formatCurrency(paid / scale, group.currency || 'NRs'))}</td>
        <td>${escapeHTML(formatCurrency(owed / scale, group.currency || 'NRs'))}</td>
        <td class="balance-${escapeHTML(balanceClass)}">
          ${balance > 0 ? '+' : ''}${escapeHTML(formatCurrency(balance / scale, group.currency || 'NRs'))}
        </td>
      </tr>
    `;
  });

  summary += `
        </tbody>
      </table>

      <h4 style="margin-top: 1.5rem;">Settlement Instructions</h4>
      <div class="settlement-instructions">
  `;

  const settlements = calculateDaySettlement(group, expenses);

  if (settlements.length === 0) {
    summary += '<p style="text-align: center;">✓ All settled!</p>';
  } else {
    settlements.forEach((instruction, index) => {
      summary += `<div class="settlement-instruction">${escapeHTML(index + 1)}. ${escapeHTML(instruction)}</div>`;
    });
  }

  summary += `
      </div>
      
      <div style="margin-top: 1rem;">
        <button data-click="markGroupAsSettled" data-arg0="${escapeHTML(group.id)}" class="btn ${group.settled ? 'btn-secondary' : 'btn-success'}" style="width: 100%;">
          ${group.settled ? '✓ Already Settled' : 'Mark as Settled'}
        </button>
      </div>
    </div>
  `;

  return summary;
}

// ==================== ADD EXPENSE TO GROUP ====================
export function addExpenseToGroup(groupId) {
  return editExpenseInGroup(groupId);
}

// Handle split type change
export function handleSplitTypeChange() {
  const splitType = document.getElementById('expSplitType').value;
  const container = document.getElementById('customSplitContainer');
  const saveBtn = document.getElementById('saveExpenseBtn');

  if (splitType === 'custom') {
    container.classList.remove('hidden');
    updateCustomSplitTotal();
    validateCustomSplit();
  } else {
    // Equal split mode
    container.classList.add('hidden');
    // Always enable button in equal mode
    if (saveBtn) {
      saveBtn.disabled = false;
    }
  }
}

// Update custom split total display
export function updateCustomSplitTotal() {
  const amountInput = document.getElementById('expAmount');
  const expectedAmount = parseFloat(amountInput?.value) || 0;
  const expectedSpan = document.getElementById('customSplitExpected');

  if (expectedSpan) {
    expectedSpan.textContent = roundToTwo(expectedAmount).toFixed(2);
  }

  validateCustomSplit();
}

// Validate custom split in real-time
export function validateCustomSplit() {
  const splitType = document.getElementById('expSplitType')?.value;

  // Only validate if in custom mode
  if (splitType !== 'custom') {
    return;
  }

  const splitInputs = document.querySelectorAll('.custom-split-input');
  const amountInput = document.getElementById('expAmount');
  const sumSpan = document.getElementById('customSplitSum');
  const statusSpan = document.getElementById('customSplitStatus');
  const saveBtn = document.getElementById('saveExpenseBtn');

  if (!splitInputs.length || !amountInput || !sumSpan || !statusSpan || !saveBtn) {
    return;
  }

  let totalSplit = 0;
  let hasInvalidInput = false;

  splitInputs.forEach((input) => {
    const value = parseFloat(input.value);
    if (isNaN(value) || value < 0) {
      hasInvalidInput = true;
      return;
    }
    totalSplit += value;
  });

  const expectedAmount = parseFloat(amountInput.value) || 0;

  // Round to 2 decimal places to avoid floating point issues
  totalSplit = roundToTwo(totalSplit);
  const expectedRounded = roundToTwo(expectedAmount);

  sumSpan.textContent = totalSplit.toFixed(2);

  const difference = Math.abs(totalSplit - expectedRounded);

  if (hasInvalidInput) {
    statusSpan.textContent = '❌ Invalid amounts';
    statusSpan.style.color = '#dc3545';
    saveBtn.disabled = true;
  } else if (expectedAmount === 0) {
    statusSpan.textContent = '⚠️ Enter total amount first';
    statusSpan.style.color = '#ffc107';
    saveBtn.disabled = true;
  } else if (difference === 0) {
    statusSpan.textContent = '✓ Valid';
    statusSpan.style.color = '#28a745';
    saveBtn.disabled = false;
  } else if (totalSplit < expectedRounded) {
    statusSpan.textContent = `⚠️ Short by ${(expectedRounded - totalSplit).toFixed(2)}`;
    statusSpan.style.color = '#fd7e14';
    saveBtn.disabled = true;
  } else {
    statusSpan.textContent = `⚠️ Over by ${(totalSplit - expectedRounded).toFixed(2)}`;
    statusSpan.style.color = '#fd7e14';
    saveBtn.disabled = true;
  }
}

// Round to 2 decimal places properly
export function roundToTwo(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export async function saveExpenseToGroup(event, groupId) {
  event.preventDefault();

  try {
    const group = await db.get('expenseGroups', groupId);

    if (!group) {
      showToast('Group not found');
      return;
    }

    prepareGroup(group);
    const expenseId = document.getElementById('expenseEditId')?.value;
    const existing = group.expenses.find((e) => e.id === expenseId);
    if (expenseId && !existing) throw new Error('Expense no longer exists');
    const members = existing ? participantsFor(group, existing) : group.members;
    const participants = members.map((m) => m.name);
    const amountInput = document.getElementById('expAmount');
    const amount = parseFloat(amountInput.value);
    const splitType = document.getElementById('expSplitType').value;

    // Validate amount
    if (isNaN(amount) || amount <= 0) {
      showToast('Please enter a valid amount greater than 0');
      return;
    }

    // Round amount to 2 decimal places
    const roundedAmount = roundToTwo(amount);

    const splits = Object.create(null);
    if (splitType === 'custom')
      for (const p of participants) {
        splits[p] = Number.parseFloat(document.getElementById(`split_${p}`).value);
      }
    const expense = {
      id: generateId(),
      description: document.getElementById('expDescription').value.trim(),
      amount: roundedAmount,
      date: document.getElementById('expDate').value,
      paidBy: document.getElementById('expPaidBy').value,
      splitType: splitType,
      splits: splitType === 'custom' ? splits : {},
      notes: document.getElementById('expNotes').value.trim(),
    };

    // Validate description
    if (!expense.description) {
      showToast('Please enter a description');
      return;
    }

    // Validate date is within group period
    if (expense.date < group.startDate || expense.date > group.endDate) {
      if (!confirmAction('Date is outside group period. Continue anyway?')) {
        return;
      }
    }

    Object.assign(expense, snapshot(expense, members, group.currency));
    if (existing) Object.assign(existing, expense, { id: expenseId });
    else group.expenses.push(expense);
    group.settled = false;
    await db.update('expenseGroups', group);
    showToast('Expense saved');
    await loadExpenses();
    viewGroupDetails(groupId);
  } catch (error) {
    showToast('Error saving expense: ' + error.message);
  }
}

// ==================== EDIT EXPENSE ====================
export async function editExpenseInGroup(groupId, expenseId) {
  closeModal();

  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  prepareGroup(group);
  const expenses = group.expenses || [];
  const expense = expenseId
    ? expenses.find((e) => e.id === expenseId)
    : { date: todayISO(), splitType: 'equal' };

  if (!expense) {
    showToast('Expense not found');
    return;
  }

  const participants = participantsFor(group, expense).map((m) => m.name);
  const step = 1 / units(group.currency);
  const form = `
    <form data-submit="saveExpenseToGroup" data-arg0="event" data-arg1="${escapeHTML(groupId)}">
      <input type="hidden" id="expenseEditId" value="${escapeHTML(expense.id)}">
      <div class="form-group">
        <label for="expDescription">Description *</label>
        <input type="text" id="expDescription" value="${escapeHTML(expense.description || '')}" required>
      </div>
      <div class="form-group">
        <label for="expAmount">Amount *</label>
        <input type="number" id="expAmount" step="${step}" min="${step}" value="${escapeHTML(expense.amount)}" required data-input="updateCustomSplitTotal">
      </div>
      ${createDateInput('expDate', 'Date *', expense.date)}
      <div class="form-group">
        <label for="expPaidBy">Paid By *</label>
        <select id="expPaidBy" required>
          ${participants
            .map(
              (p) => `
            <option value="${escapeHTML(p)}" ${expense.paidBy === p ? 'selected' : ''}>${escapeHTML(p)}</option>
          `,
            )
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="expSplitType">Split Type *</label>
        <select id="expSplitType" data-change="handleSplitTypeChange" required>
          <option value="equal" ${expense.splitType === 'equal' ? 'selected' : ''}>Equal Split</option>
          <option value="custom" ${expense.splitType === 'custom' ? 'selected' : ''}>Custom Split</option>
        </select>
      </div>
      <div id="customSplitContainer" class="${expense.splitType === 'custom' ? '' : 'hidden'}">
        <label>Custom Split Amounts</label>
        <div id="customSplitValidation" style="margin-bottom: 0.5rem; padding: 0.5rem; background: #f0f0f0; border-radius: 4px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
            <span>Total Split: <strong id="customSplitSum">0.00</strong></span>
            <span>Expected: <strong id="customSplitExpected">0.00</strong></span>
            <span id="customSplitStatus" style="font-weight: bold;"></span>
          </div>
        </div>
        ${participants
          .map(
            (p) => `
          <div class="form-group">
            <label for="split_${escapeHTML(p)}">${escapeHTML(p)}</label>
            <input type="number" id="split_${escapeHTML(p)}" step="${step}" min="0" value="${escapeHTML((expense.splits && expense.splits[p]) || 0)}" class="custom-split-input" data-input="validateCustomSplit">
          </div>
        `,
          )
          .join('')}
        <small style="color: var(--text-secondary);">Total must equal the expense amount</small>
      </div>
      <div class="form-group">
        <label for="expNotes">Notes</label>
        <textarea id="expNotes">${escapeHTML(expense.notes || '')}</textarea>
      </div>
      <div class="form-actions">
        <button type="button" data-click="viewGroupDetails" data-arg0="${escapeHTML(groupId)}" class="btn btn-secondary">Cancel</button>
        <button type="submit" class="btn btn-primary" id="saveExpenseBtn">${expenseId ? 'Update' : 'Add'} Expense</button>
      </div>
    </form>
  `;

  openModal(expenseId ? 'Edit Expense' : 'Add Expense to Group', form);
  handleSplitTypeChange();
}

// ==================== EXPENSE ACTIONS ====================
export async function viewExpenseInGroup(groupId, expenseId) {
  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  const expenses = group.expenses || [];
  const expense = expenses.find((e) => e.id === expenseId);

  if (!expense) {
    showToast('Expense not found');
    return;
  }
  prepareGroup(group);
  let content = `
    <div class="expense-detail-view">
      <h4>${escapeHTML(expense.description)}</h4>
      <p><strong>Amount:</strong> ${escapeHTML(formatCurrency(expense.amount || 0, group.currency || 'NRs'))}</p>
      <p><strong>Date:</strong> ${escapeHTML(formatDate(expense.date))}</p>
      <p><strong>Paid By:</strong> ${escapeHTML(expense.paidBy)}</p>
      <p><strong>Split Type:</strong> ${expense.splitType === 'equal' ? 'Equal Split' : 'Custom Split'}</p>
      ${expense.notes ? `<p><strong>Notes:</strong> ${escapeHTML(expense.notes)}</p>` : ''}
      
      <h4 style="margin-top: 1rem;">Split Details:</h4>
      <table class="split-details-table">
        <thead>
          <tr>
            <th>Person</th>
            <th>Share</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
  `;
  expense.shares.forEach(({ id, amount }) => {
    const person = group.members.find((m) => m.id === id).name;
    const share = amount / units(group.currency);
    const isPayer = person === expense.paidBy;

    content += `
      <tr>
        <td><strong>${escapeHTML(person)}</strong></td>
        <td>${escapeHTML(formatCurrency(share, group.currency || 'NRs'))}</td>
        <td>${isPayer ? '<span class="badge-active">Paid</span>' : '<span class="badge-warning">Owes</span>'}</td>
      </tr>
    `;
  });

  content += `
        </tbody>
      </table>
    </div>
    <div class="form-actions" style="margin-top: 1rem;">
      <button data-click="viewGroupDetails" data-arg0="${escapeHTML(groupId)}" class="btn btn-primary">Back to Group</button>
    </div>
  `;

  openModal('Expense Details', content);
}

export async function deleteExpenseFromGroup(groupId, expenseId) {
  if (!confirmAction('Delete this expense?')) return;

  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  group.settled = false;
  group.expenses = (group.expenses || []).filter((e) => e.id !== expenseId);

  await db.update('expenseGroups', group);
  showToast('Expense deleted!');
  await loadExpenses();
  viewGroupDetails(groupId);
}

// ==================== GROUP ACTIONS ====================
export async function editExpenseGroup(id) {
  const group = await db.get('expenseGroups', id);

  if (!group) {
    showToast('Group not found');
    return;
  }

  const participants = group.participants || [];

  const form = `
    <form data-submit="saveExpenseGroup" data-arg0="event">
      <input type="hidden" id="groupId" value="${escapeHTML(group.id)}">
      <div class="form-group">
        <label for="groupName">Group Name *</label>
        <input type="text" id="groupName" value="${escapeHTML(group.name)}" required>
      </div>
      <div class="form-group">
        <label for="groupDescription">Description</label>
        <textarea id="groupDescription">${escapeHTML(group.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="groupCurrency">Currency</label>
        <select id="groupCurrency">
          <option value="NRs" ${group.currency === 'NRs' ? 'selected' : ''}>NRs</option>
          <option value="USD" ${group.currency === 'USD' ? 'selected' : ''}>USD</option>
          <option value="EUR" ${group.currency === 'EUR' ? 'selected' : ''}>EUR</option>
          <option value="GBP" ${group.currency === 'GBP' ? 'selected' : ''}>GBP</option>
          <option value="INR" ${group.currency === 'INR' ? 'selected' : ''}>INR</option>
          <option value="JPY" ${group.currency === 'JPY' ? 'selected' : ''}>JPY</option>
        </select>
      </div>
      ${createDateInput('groupStartDate', 'Start Date *', group.startDate)}
      ${createDateInput('groupEndDate', 'End Date *', group.endDate)}
      <div class="form-group">
        <label>Participants *</label>
        <p style="color: var(--text-secondary); font-size: 0.875rem;">Add participants for future expenses. Existing shares are preserved.</p>
        <div id="participantsList" class="participant-list">
          ${
            participants.length > 0
              ? participants
                  .map(
                    (p) => `
            <div class="participant-item">
              <input type="text" placeholder="Participant Name" class="participant-name" value="${escapeHTML(p)}" required>
              <button type="button" data-click="removeGroupParticipant" data-arg0="this" class="btn btn-danger">−</button>
            </div>
          `,
                  )
                  .join('')
              : `
            <div class="participant-item">
              <input type="text" placeholder="Participant Name" class="participant-name" required>
              <button type="button" data-click="removeGroupParticipant" data-arg0="this" class="btn btn-danger">−</button>
            </div>
          `
          }
        </div>
        <button type="button" data-click="addGroupParticipant" class="btn btn-secondary">+ Add Participant</button>
      </div>
      <div class="form-actions">
        <button type="button" data-click="closeModal" class="btn btn-secondary">Cancel</button>
        <button type="submit" class="btn btn-primary">Update Group</button>
      </div>
    </form>
  `;

  openModal('Edit Expense Group', form);
}

export async function deleteExpenseGroup(id) {
  if (confirmAction('Delete this expense group and all its expenses?')) {
    await db.delete('expenseGroups', id);
    showToast('Expense group deleted!');
    loadExpenses();
  }
}

export async function viewGroupSummary(groupId) {
  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  const summary = generateSettlementSummary(group);

  openModal(`${group.name} - Settlement Summary`, summary);
}

export async function markGroupAsSettled(groupId) {
  const group = await db.get('expenseGroups', groupId);

  if (!group) {
    showToast('Group not found');
    return;
  }

  group.settled = !group.settled;

  await db.update('expenseGroups', group);
  showToast(group.settled ? 'Group marked as settled!' : 'Group marked as pending');
  await loadExpenses();
  viewGroupDetails(groupId);
}

// ==================== TAB SWITCHING ====================
export function switchExpenseTab(event, tabName) {
  // Remove active from all tabs
  document.querySelectorAll('.expense-tab').forEach((tab) => tab.classList.remove('active'));
  document
    .querySelectorAll('.expense-tab-content')
    .forEach((content) => content.classList.remove('active'));

  // Add active to clicked tab
  event.target.classList.add('active');
  document.getElementById(`${tabName}Tab`).classList.add('active');
}
