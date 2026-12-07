const loginView = document.querySelector("#login-view");
const appView = document.querySelector("#app-view");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const appError = document.querySelector("#app-error");
const employeeDialog = document.querySelector("#employee-dialog");
const employeeForm = document.querySelector("#employee-form");
const rows = document.querySelector("#employee-rows");
const loadingState = document.querySelector("#loading-state");
const emptyState = document.querySelector("#empty-state");
let authorization = "";
let editingEmployeeId = null;

function makeBasicToken(username, password) {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return `Basic ${btoa(binary)}`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: authorization,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401) {
    signOut();
    throw new Error("Your session ended. Please sign in again.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Something went wrong. Please try again.");
  }
  return response.status === 204 ? null : response.json();
}

function showLogin() {
  loginView.hidden = false;
  appView.hidden = true;
}

function signOut() {
  authorization = "";
  loginForm.reset();
  loginError.hidden = true;
  appError.hidden = true;
  showLogin();
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
}

function addCell(row, content, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  if (content instanceof Node) cell.append(content);
  else cell.textContent = content;
  row.append(cell);
  return cell;
}

function renderEmployees(employees) {
  rows.replaceChildren();
  document.querySelector("#employee-count").textContent = employees.length;
  loadingState.hidden = true;
  emptyState.hidden = employees.length !== 0;
  document.querySelector("table").hidden = employees.length === 0;

  for (const employee of employees) {
    const row = document.createElement("tr");
    const name = document.createElement("div");
    name.className = "employee-name-cell";
    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = initials(employee.name);
    const nameText = document.createElement("span");
    nameText.textContent = employee.name;
    name.append(avatar, nameText);
    addCell(row, name);
    addCell(row, employee.department);

    const actions = document.createElement("div");
    actions.className = "row-actions";
    const editButton = document.createElement("button");
    editButton.className = "row-action";
    editButton.type = "button";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => openEmployeeDialog(employee));
    const deleteButton = document.createElement("button");
    deleteButton.className = "row-action delete";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteEmployee(employee));
    actions.append(editButton, deleteButton);
    addCell(row, actions);
    rows.append(row);
  }
}

async function loadEmployees() {
  loadingState.hidden = false;
  emptyState.hidden = true;
  document.querySelector("table").hidden = true;
  appError.hidden = true;
  try {
    renderEmployees(await api("/employees"));
  } catch (error) {
    loadingState.hidden = true;
    appError.textContent = error.message;
    appError.hidden = false;
  }
}

function openEmployeeDialog(employee = null) {
  editingEmployeeId = employee?.id ?? null;
  document.querySelector("#dialog-title").textContent = employee ? "Edit employee" : "Add employee";
  document.querySelector("#save-employee").textContent = employee ? "Save changes" : "Save employee";
  document.querySelector("#employee-name").value = employee?.name ?? "";
  document.querySelector("#employee-department").value = employee?.department ?? "";
  document.querySelector("#dialog-error").hidden = true;
  employeeDialog.showModal();
  document.querySelector("#employee-name").focus();
}

async function deleteEmployee(employee) {
  if (!window.confirm(`Remove ${employee.name} from the directory?`)) return;
  try {
    await api(`/employees/${employee.id}`, { method: "DELETE" });
    await loadEmployees();
  } catch (error) {
    appError.textContent = error.message;
    appError.hidden = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.querySelector("#login-button");
  const username = document.querySelector("#username").value.trim();
  const password = document.querySelector("#password").value;
  loginError.hidden = true;
  button.disabled = true;
  button.querySelector("span").textContent = "Signing in...";
  const candidate = makeBasicToken(username, password);
  try {
    const response = await fetch("/auth/login", { method: "POST", headers: { Authorization: candidate } });
    if (!response.ok) throw new Error(response.status === 401 ? "Username or password is incorrect." : "Unable to sign in. Please try again.");
    const user = await response.json();
    authorization = candidate;
    document.querySelector("#signed-in-user").textContent = user.username;
    loginView.hidden = true;
    appView.hidden = false;
    await loadEmployees();
  } catch (error) {
    loginError.textContent = error.message;
    loginError.hidden = false;
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Sign in";
  }
});

document.querySelector("#logout-button").addEventListener("click", signOut);
document.querySelector("#add-employee-button").addEventListener("click", () => openEmployeeDialog());
document.querySelector("#empty-add-button").addEventListener("click", () => openEmployeeDialog());
document.querySelector("#close-dialog").addEventListener("click", () => employeeDialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => employeeDialog.close());

employeeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const errorLabel = document.querySelector("#dialog-error");
  const saveButton = document.querySelector("#save-employee");
  const payload = {
    name: document.querySelector("#employee-name").value.trim(),
    department: document.querySelector("#employee-department").value.trim(),
  };
  saveButton.disabled = true;
  errorLabel.hidden = true;
  try {
    const path = editingEmployeeId === null ? "/employees" : `/employees/${editingEmployeeId}`;
    await api(path, { method: editingEmployeeId === null ? "POST" : "PUT", body: JSON.stringify(payload) });
    employeeDialog.close();
    await loadEmployees();
  } catch (error) {
    errorLabel.textContent = error.message;
    errorLabel.hidden = false;
  } finally {
    saveButton.disabled = false;
  }
});