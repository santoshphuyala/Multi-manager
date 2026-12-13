import { closeModal, showToast, toggleDropdown } from './utils.js';
import { db } from './db.js';
import { stores } from './stores.js';
import { changeTheme, loadSettings, setNewPin, togglePinProtection, verifyPin } from './settings.js';
import {
  deleteMedicine,
  editMedicine,
  loadMedicines,
  saveMedicine,
  showAddMedicine,
} from './medicine.js';
import {
  deleteSubscription,
  editSubscription,
  loadSubscriptions,
  saveSubscription,
  showAddSubscription,
} from './subscription.js';
import {
  addExpenseToGroup,
  addGroupParticipant,
  deleteExpenseFromGroup,
  deleteExpenseGroup,
  editExpenseGroup,
  editExpenseInGroup,
  handleSplitTypeChange,
  loadExpenses,
  markGroupAsSettled,
  removeGroupParticipant,
  saveExpenseGroup,
  saveExpenseToGroup,
  showAddExpenseGroup,
  switchExpenseTab,
  updateCustomSplitTotal,
  validateCustomSplit,
  viewExpenseInGroup,
  viewGroupDetails,
  viewGroupSummary,
} from './expense.js';
import { deleteTravel, editTravel, loadTravels, saveTravel, showAddTravel } from './travel.js';
import {
  deleteInsurance,
  editInsurance,
  loadInsurances,
  saveInsurance,
  showAddInsurance,
} from './insurance.js';
import {
  deleteBill,
  editBill,
  loadBills,
  markBillPaid,
  saveBill,
  showAddBill,
  viewBillHistory,
} from './bill.js';
import {
  addFuelLog,
  addMaintenance,
  deleteVehicle,
  editVehicle,
  loadVehicles,
  saveFuelLog,
  saveMaintenance,
  saveVehicle,
  showAddVehicle,
  viewVehicleDetails,
} from './vehicle.js';
import {
  addAppointment,
  addMedicalRecord,
  addVaccination,
  deletePet,
  editPet,
  loadPets,
  saveAppointment,
  saveMedicalRecord,
  savePet,
  saveVaccination,
  showAddPet,
  switchPetTab,
  viewPetDetails,
} from './pet.js';
import {
  addCustomField,
  backToCustom,
  deleteCategory,
  deleteCustomItem,
  editCategory,
  editCustomItem,
  loadCustomCategories,
  removeCustomField,
  saveCustomCategory,
  saveCustomItem,
  selectCategory,
  showAddCustomCategory,
  showAddCustomItem,
} from './custom.js';
import {
  clearAllData,
  exportAllDataFormat,
  exportCustomData,
  exportExpenseGroup,
  exportModuleData,
  importAllDataFormat,
  importCustomData,
  importModuleData,
} from './backup.js';
// Main Application Controller

window.addEventListener('databaseblocked', () =>
  showToast('Close other Multi Manager tabs to finish upgrading.'),
);
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .catch(() => showToast('Offline installation unavailable'));
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await db.init();
    loadSettings();
    await updateDashboard();
  } catch {
    showToast('Could not load local records. Check browser storage permissions.');
  }
});
// Module Navigation
function showModule(moduleName) {
  // Hide all modules
  document.querySelectorAll('.module').forEach((module) => {
    module.classList.remove('active');
  });

  // Show selected module
  const selectedModule = document.getElementById(`${moduleName}Module`);
  if (selectedModule) {
    selectedModule.classList.add('active');
  }

  // Update navigation
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.classList.remove('active');
  });

  // Find and activate the correct nav item
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach((item) => {
    if (item.dataset.arg0 === moduleName) {
      item.classList.add('active');
    }
  });

  closeSidebar();
  const loaders = {
    medicine: loadMedicines,
    subscription: loadSubscriptions,
    expense: loadExpenses,
    travel: loadTravels,
    insurance: loadInsurances,
    bill: loadBills,
    vehicle: loadVehicles,
    pet: loadPets,
    custom: loadCustomCategories,
    dashboard: updateDashboard,
  };
  return loaders[moduleName]?.();
}
function showSettings() {
  return showModule('settings');
}
function closeSidebar() {
  for (const id of ['sidebar', 'overlay']) document.getElementById(id).classList.remove('active');
}
// Sidebar Toggle
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');

  sidebar.classList.toggle('active');
  overlay.classList.toggle('active');
}

async function updateDashboard() {
  await Promise.all(
    Object.entries(stores).map(async ([store, module]) => {
      if (module) document.getElementById(module + 'Count').textContent = await db.count(store);
    }),
  );
}
// Handle online/offline status
window.addEventListener('online', () => {
  showToast('You are back online! 🌐');
});

window.addEventListener('offline', () => {
  showToast('You are offline. Changes will be saved locally. 📴');
});

// Close modal on overlay click
document.addEventListener('click', (e) => {
  const modal = document.getElementById('modal');
  if (e.target === modal) {
    closeModal();
  }
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const modal = document.getElementById('modal');
    if (!modal.classList.contains('hidden')) {
      closeModal();
    }
  }
});

// Dispatch only explicitly registered actions; no evaluation of attribute text.
const actions = {
  addAppointment,
  addCustomField,
  addExpenseToGroup,
  addFuelLog,
  addGroupParticipant,
  addMaintenance,
  addMedicalRecord,
  addVaccination,
  backToCustom,
  changeTheme,
  clearAllData,
  closeModal,
  deleteBill,
  deleteCategory,
  deleteCustomItem,
  deleteExpenseFromGroup,
  deleteExpenseGroup,
  deleteInsurance,
  deleteMedicine,
  deletePet,
  deleteSubscription,
  deleteTravel,
  deleteVehicle,
  editBill,
  editCategory,
  editCustomItem,
  editExpenseGroup,
  editExpenseInGroup,
  editInsurance,
  editMedicine,
  editPet,
  editSubscription,
  editTravel,
  editVehicle,
  exportAllDataFormat,
  exportCustomData,
  exportExpenseGroup,
  exportModuleData,
  handleSplitTypeChange,
  importAllDataFormat,
  importCustomData,
  importModuleData,
  markBillPaid,
  markGroupAsSettled,
  removeCustomField,
  removeGroupParticipant,
  saveAppointment,
  saveBill,
  saveCustomCategory,
  saveCustomItem,
  saveExpenseGroup,
  saveExpenseToGroup,
  saveFuelLog,
  saveInsurance,
  saveMaintenance,
  saveMedicalRecord,
  saveMedicine,
  savePet,
  saveSubscription,
  saveTravel,
  saveVaccination,
  saveVehicle,
  selectCategory,
  setNewPin,
  showAddBill,
  showAddCustomCategory,
  showAddCustomItem,
  showAddExpenseGroup,
  showAddInsurance,
  showAddMedicine,
  showAddPet,
  showAddSubscription,
  showAddTravel,
  showAddVehicle,
  showModule,
  showSettings,
  switchExpenseTab,
  switchPetTab,
  toggleDropdown,
  togglePinProtection,
  toggleSidebar,
  updateCustomSplitTotal,
  validateCustomSplit,
  verifyPin,
  viewBillHistory,
  viewExpenseInGroup,
  viewGroupDetails,
  viewGroupSummary,
  viewPetDetails,
  viewVehicleDetails,
};
for (const type of ['click', 'change', 'submit', 'input']) {
  document.addEventListener(type, async (event) => {
    const node = event.target.closest(`[data-${type}]`);
    if (!node) return;
    if (type === 'click' || type === 'submit') event.preventDefault();
    const name = node.dataset[type];
    if (!Object.hasOwn(actions, name)) return;
    const args = [];
    for (let i = 0; node.hasAttribute('data-arg' + i); i++) {
      const value = node.dataset['arg' + i];
      args.push(
        value === 'event' && i === 0
          ? event
          : value === 'this' && i === 0
            ? node
            : (i === 0 || type === 'submit') && /^\d+$/.test(value)
              ? Number(value)
              : value,
      );
    }
    try {
      await actions[name](...args);
    } catch (error) {
      showToast('Action failed: ' + error.message);
    }
  });
}
