/* ===========================
   ScheduleGeniusAI Main Script
   =========================== */

document.addEventListener("DOMContentLoaded", () => {
  initNavbar();
  initMobileMenu();
  initLoginNavigation();
  initDashboardPreview();
  initPreviewHighlight();
  initPasswordToggles();
  initLoginForm();
  initRegisterForm();
  initLogoutLinks();
  initializeProtectedWorkspace();
});

window.addEventListener("schedule-genius-session-expired", () => {
  if (document.body.classList.contains("dashboard-page")) {
    window.location.replace("login.html?reason=session-expired");
  }
});

async function initializeProtectedWorkspace() {
  if (!document.body.classList.contains("dashboard-page")) return;

  const pageRoot = document.querySelector(".dashboard-main");
  if (!pageRoot || pageRoot.dataset.apiStartupStarted === "true") return;
  pageRoot.dataset.apiStartupStarted = "true";
  pageRoot.setAttribute("aria-busy", "true");

  const statusElement = document.querySelector(
    "#dashboardToast, #subjectsToast, #tasksToast, #aiSchedToast"
  );
  if (statusElement) {
    statusElement.textContent = "Loading your account data...";
    statusElement.hidden = false;
  }

  const api = window.ScheduleGeniusAPI;
  if (!api) {
    window.location.replace("login.html?reason=auth-required");
    return;
  }

  try {
    if (!api.hasAccessToken()) {
      window.location.replace("login.html?reason=auth-required");
      return;
    }
    const [userResult, subjectResult, taskResult] = await Promise.all([
      api.auth.me(),
      api.subjects.list(),
      api.tasks.list(),
    ]);
    if (!Array.isArray(subjectResult.subjects) || !Array.isArray(taskResult.tasks)) {
      throw new Error("The backend returned invalid subject or task data.");
    }
    setSubjectsData(subjectResult.subjects);
    setTasksData(taskResult.tasks);
    updateAuthenticatedUser(userResult.user);
    if (statusElement) {
      statusElement.textContent = "";
      statusElement.hidden = true;
    }
    pageRoot.removeAttribute("aria-busy");

    initDashboard();
    initSubjectsPage();
    initTasksPage();
    initAiSchedulePage();
  } catch (error) {
    pageRoot.removeAttribute("aria-busy");
    if (statusElement) {
      statusElement.textContent = `Unable to load your data: ${error.message}`;
      statusElement.hidden = false;
    }
  }
}

function updateAuthenticatedUser(user) {
  if (!user) return;
  const displayName = user.full_name || user.email || "Student";
  const nameElement = document.querySelector(".avatar-name");
  const welcomeElement = document.querySelector(".topbar-welcome");
  const initialsElement = document.querySelector(".avatar-circle");
  if (nameElement) nameElement.textContent = displayName;
  if (welcomeElement && document.getElementById("view-overview")) {
    welcomeElement.textContent = `Welcome back, ${displayName}!`;
  }
  if (initialsElement) {
    initialsElement.textContent = displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  }
}

function initLogoutLinks() {
  document
    .querySelectorAll("a.sidebar-logout, a.profile-menu-item.text-danger")
    .forEach((link) => {
      link.addEventListener("click", async (event) => {
        event.preventDefault();
        if (link.dataset.logoutPending === "true") return;
        link.dataset.logoutPending = "true";

        let logoutFailed = false;
        try {
          await window.ScheduleGeniusAPI.auth.logout();
        } catch (error) {
          logoutFailed = true;
        } finally {
          try {
            window.ScheduleGeniusAPI.clearAccessToken();
          } catch (error) {
            logoutFailed = true;
            console.error("Could not clear the session token.", error);
          }
        }

        window.location.replace(
          logoutFailed ? "login.html?reason=logout-unconfirmed" : "login.html"
        );
      });
    });
}

/* ---------------------------
   Navbar Scroll & Active Links
   --------------------------- */
function initNavbar() {
  const navbar = document.getElementById("navbar");
  const navLinks = document.querySelectorAll(".nav-link");
  const sections = ["home", "features", "how-it-works", "about"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  function updateScrollState() {
    if (navbar) {
      navbar.classList.toggle("scrolled", window.scrollY > 12);
    }

    if (sections.length === 0) return;

    const scrollMarker = window.scrollY + 130;
    let currentId = "home";

    sections.forEach((section) => {
      if (scrollMarker >= section.offsetTop) {
        currentId = section.id;
      }
    });

    navLinks.forEach((link) => {
      const target = link.getAttribute("href")?.replace("#", "");
      link.classList.toggle("active", target === currentId);
    });
  }

  window.addEventListener("scroll", updateScrollState, { passive: true });
  updateScrollState();
}

/* ---------------------------
   Mobile Navigation Menu
   --------------------------- */
function initMobileMenu() {
  const toggleBtn = document.getElementById("mobileToggle");
  const mobileMenu = document.getElementById("mobileMenu");

  if (!toggleBtn || !mobileMenu) return;

  function setMenuOpen(isOpen) {
    mobileMenu.hidden = !isOpen;
    toggleBtn.classList.toggle("open", isOpen);
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
    toggleBtn.setAttribute(
      "aria-label",
      isOpen ? "Close navigation menu" : "Open navigation menu"
    );
  }

  toggleBtn.addEventListener("click", () => {
    const isCurrentlyOpen = !mobileMenu.hidden;
    setMenuOpen(!isCurrentlyOpen);
  });

  // Close menu when clicking any mobile nav link or CTA
  mobileMenu.querySelectorAll("a, button").forEach((item) => {
    item.addEventListener("click", () => {
      setMenuOpen(false);
    });
  });

  // Close menu when resizing back to desktop width
  window.addEventListener("resize", () => {
    if (window.innerWidth > 768 && !mobileMenu.hidden) {
      setMenuOpen(false);
    }
  });

  // Close on Escape key
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !mobileMenu.hidden) {
      setMenuOpen(false);
      toggleBtn.focus();
    }
  });
}

/* ---------------------------
   Homepage Login Navigation
   --------------------------- */
function initLoginNavigation() {
  const loginButtons = [
    document.getElementById("loginBtn"),
    document.getElementById("mobileLoginBtn"),
  ].filter(Boolean);

  loginButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      window.location.href = "login.html";
    });
  });
}

/* ---------------------------
   Interactive Study Planner Preview
   --------------------------- */
function initDashboardPreview() {
  const taskListEl = document.getElementById("previewTaskList");
  const dayLabelEl = document.getElementById("previewDayLabel");
  const progressTextEl = document.getElementById("previewProgressText");
  const progressBarEl = document.getElementById("previewProgressBar");
  const progressWrapEl = document.getElementById("previewProgressBarWrap");
  const focusHoursEl = document.getElementById("previewFocusHours");
  const nextDeadlineEl = document.getElementById("previewNextDeadline");
  const dayTabs = document.querySelectorAll(".day-tab");

  if (!taskListEl || dayTabs.length === 0) return;

  const scheduleData = {
    mon: {
      label: "Monday · 4 study blocks",
      focusHours: "5.5 hrs",
      nextDeadline: "Algorithms · 2d",
      tasks: [
        {
          id: "mon-1",
          title: "Data Structures: Tree Traversal Review",
          time: "09:00 AM - 10:30 AM",
          priority: "High",
          completed: true,
        },
        {
          id: "mon-2",
          title: "Linear Algebra: Eigenvalues Problem Set",
          time: "11:00 AM - 12:30 PM",
          priority: "High",
          completed: true,
        },
        {
          id: "mon-3",
          title: "Database Systems: SQL Normalization Notes",
          time: "02:30 PM - 04:00 PM",
          priority: "Medium",
          completed: false,
        },
        {
          id: "mon-4",
          title: "Technical Writing: Draft Lab Abstract",
          time: "05:00 PM - 06:00 PM",
          priority: "Medium",
          completed: false,
        },
      ],
    },
    tue: {
      label: "Tuesday · 4 study blocks",
      focusHours: "4.5 hrs",
      nextDeadline: "Physics Lab · 3d",
      tasks: [
        {
          id: "tue-1",
          title: "Algorithms: Dynamic Programming Practice",
          time: "08:30 AM - 10:00 AM",
          priority: "High",
          completed: true,
        },
        {
          id: "tue-2",
          title: "Physics II: Electromagnetism Flashcards",
          time: "01:00 PM - 02:00 PM",
          priority: "Medium",
          completed: false,
        },
        {
          id: "tue-3",
          title: "Operating Systems: Process Scheduling Quiz Prep",
          time: "03:00 PM - 04:30 PM",
          priority: "High",
          completed: false,
        },
        {
          id: "tue-4",
          title: "Evening Recap & Next-Day AI Sync",
          time: "07:00 PM - 07:30 PM",
          priority: "Medium",
          completed: false,
        },
      ],
    },
    wed: {
      label: "Wednesday · 3 study blocks",
      focusHours: "4.0 hrs",
      nextDeadline: "Midterm Prep · 5d",
      tasks: [
        {
          id: "wed-1",
          title: "Computer Networks: TCP/IP Packet Analysis",
          time: "09:30 AM - 11:00 AM",
          priority: "High",
          completed: true,
        },
        {
          id: "wed-2",
          title: "Calculus III: Vector Fields Practice",
          time: "02:00 PM - 03:30 PM",
          priority: "Medium",
          completed: true,
        },
        {
          id: "wed-3",
          title: "Software Engineering: Sprint User Stories",
          time: "04:30 PM - 05:30 PM",
          priority: "Medium",
          completed: false,
        },
      ],
    },
  };

  let activeDay = "mon";

  function renderDay(dayKey) {
    activeDay = dayKey;
    const day = scheduleData[dayKey];
    if (!day) return;

    dayTabs.forEach((tab) => {
      const isSelected = tab.dataset.day === dayKey;
      tab.classList.toggle("active", isSelected);
      tab.setAttribute("aria-selected", String(isSelected));
    });

    if (dayLabelEl) dayLabelEl.textContent = day.label;
    if (focusHoursEl) focusHoursEl.textContent = day.focusHours;
    if (nextDeadlineEl) nextDeadlineEl.textContent = day.nextDeadline;

    taskListEl.innerHTML = "";

    day.tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = `schedule-item${task.completed ? " completed" : ""}`;
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-pressed", String(task.completed));

      const priorityClass = task.completed
        ? "priority-done"
        : task.priority === "High"
        ? "priority-high"
        : "priority-medium";
      const priorityLabel = task.completed ? "Done" : task.priority;

      li.innerHTML = `
        <div class="schedule-left">
          <span class="task-checkbox" aria-hidden="true">${task.completed ? "✓" : ""}</span>
          <div class="task-info">
            <span class="task-title"></span>
            <span class="task-time"></span>
          </div>
        </div>
        <span class="priority-pill ${priorityClass}">${priorityLabel}</span>
      `;

      li.querySelector(".task-title").textContent = task.title;
      li.querySelector(".task-time").textContent = task.time;

      const toggleTask = () => {
        task.completed = !task.completed;
        renderDay(activeDay);
      };

      li.addEventListener("click", toggleTask);
      li.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggleTask();
        }
      });

      taskListEl.appendChild(li);
    });

    updateProgress(day.tasks);
  }

  function updateProgress(tasks) {
    const total = tasks.length;
    const done = tasks.filter((t) => t.completed).length;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;

    if (progressTextEl) {
      progressTextEl.textContent = `${done} of ${total} completed (${percent}%)`;
    }
    if (progressBarEl) {
      progressBarEl.style.width = `${percent}%`;
    }
    if (progressWrapEl) {
      progressWrapEl.setAttribute("aria-valuenow", String(percent));
    }
  }

  dayTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const dayKey = tab.dataset.day;
      if (dayKey && scheduleData[dayKey]) {
        renderDay(dayKey);
      }
    });
  });

  renderDay(activeDay);
}

/* ---------------------------
   Highlight Dashboard Preview on CTA Jump
   --------------------------- */
function initPreviewHighlight() {
  const tryPreviewBtn = document.getElementById("tryPreviewBtn");
  const previewContainer = document.getElementById("dashboardPreview");

  if (!tryPreviewBtn || !previewContainer) return;

  tryPreviewBtn.addEventListener("click", () => {
    previewContainer.classList.remove("highlight-pulse");
    // Trigger reflow to restart subtle highlight pulse
    void previewContainer.offsetWidth;
    previewContainer.classList.add("highlight-pulse");

    setTimeout(() => {
      previewContainer.classList.remove("highlight-pulse");
    }, 1600);
  });
}

/* ---------------------------
   Auth Form Shared Helpers
   --------------------------- */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function setFieldError(inputEl, errorEl, message) {
  if (inputEl) {
    inputEl.classList.add("input-error");
    inputEl.setAttribute("aria-invalid", "true");
  }
  if (errorEl) {
    errorEl.textContent = message;
  }
}

function clearFieldError(inputEl, errorEl) {
  if (inputEl) {
    inputEl.classList.remove("input-error");
    inputEl.removeAttribute("aria-invalid");
  }
  if (errorEl) {
    errorEl.textContent = "";
  }
}

function showFormAlert(alertEl, type, message) {
  if (!alertEl) return;
  alertEl.className = `form-alert ${type}`;
  alertEl.textContent = message;
  alertEl.hidden = false;
}

function hideFormAlert(alertEl) {
  if (!alertEl) return;
  alertEl.hidden = true;
  alertEl.textContent = "";
  alertEl.className = "form-alert";
}

/* ---------------------------
   Show / Hide Password Toggles
   --------------------------- */
function initPasswordToggles() {
  const toggleButtons = document.querySelectorAll(".password-toggle");

  toggleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.target;
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;

      const isCurrentlyHidden = input.type === "password";
      input.type = isCurrentlyHidden ? "text" : "password";
      button.setAttribute("aria-pressed", String(isCurrentlyHidden));
      button.setAttribute(
        "aria-label",
        isCurrentlyHidden ? "Hide password" : "Show password"
      );

      const eyeIcon = button.querySelector(".icon-eye");
      const eyeOffIcon = button.querySelector(".icon-eye-off");
      if (eyeIcon) eyeIcon.hidden = isCurrentlyHidden;
      if (eyeOffIcon) eyeOffIcon.hidden = !isCurrentlyHidden;
    });
  });
}

/* ---------------------------
   Login Form Validation
   --------------------------- */
function initLoginForm() {
  const form = document.getElementById("loginForm");
  if (!form) return;

  const emailInput = document.getElementById("loginEmail");
  const passwordInput = document.getElementById("loginPassword");
  const emailError = document.getElementById("loginEmailError");
  const passwordError = document.getElementById("loginPasswordError");
  const alertEl = document.getElementById("loginAlert");
  const forgotLink = document.getElementById("forgotPasswordLink");

  const reason = new URLSearchParams(window.location.search).get("reason");
  if (reason === "auth-required") {
    showFormAlert(alertEl, "info", "Please log in to access your study workspace.");
  } else if (reason === "session-expired") {
    showFormAlert(alertEl, "error", "Your session expired. Please log in again.");
  } else if (reason === "logout-unconfirmed") {
    showFormAlert(
      alertEl,
      "info",
      "You were signed out on this device, but the backend could not confirm remote sign-out."
    );
  }

  function validateEmailField() {
    const email = emailInput.value.trim();
    if (!email) {
      setFieldError(emailInput, emailError, "Email address is required.");
      return false;
    }
    if (!isValidEmail(email)) {
      setFieldError(
        emailInput,
        emailError,
        "Please enter a valid email address."
      );
      return false;
    }
    clearFieldError(emailInput, emailError);
    return true;
  }

  function validatePasswordField() {
    const password = passwordInput.value;
    if (!password) {
      setFieldError(passwordInput, passwordError, "Password is required.");
      return false;
    }
    clearFieldError(passwordInput, passwordError);
    return true;
  }

  emailInput.addEventListener("input", () => {
    if (emailInput.classList.contains("input-error")) validateEmailField();
    hideFormAlert(alertEl);
  });

  passwordInput.addEventListener("input", () => {
    if (passwordInput.classList.contains("input-error")) validatePasswordField();
    hideFormAlert(alertEl);
  });

  if (forgotLink) {
    forgotLink.addEventListener("click", (event) => {
      event.preventDefault();
      showFormAlert(
        alertEl,
        "info",
        "Password reset is not available yet."
      );
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideFormAlert(alertEl);

    const isEmailValid = validateEmailField();
    const isPasswordValid = validatePasswordField();

    if (!isEmailValid || !isPasswordValid) {
      showFormAlert(
        alertEl,
        "error",
        "Please fix the highlighted fields before logging in."
      );
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    const originalLabel = submitButton ? submitButton.textContent : "";
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Signing in...";
    }

    try {
      const result = await window.ScheduleGeniusAPI.auth.login({
        email: emailInput.value.trim(),
        password: passwordInput.value,
      });
      window.ScheduleGeniusAPI.setAccessToken(result.access_token);
      passwordInput.value = "";
      window.location.replace("dashboard.html");
    } catch (error) {
      showFormAlert(alertEl, "error", error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    }
  });
}

/* ---------------------------
   Registration Form Validation
   --------------------------- */
function initRegisterForm() {
  const form = document.getElementById("registerForm");
  if (!form) return;

  const nameInput = document.getElementById("registerName");
  const emailInput = document.getElementById("registerEmail");
  const passwordInput = document.getElementById("registerPassword");
  const confirmInput = document.getElementById("registerConfirmPassword");
  const nameError = document.getElementById("registerNameError");
  const emailError = document.getElementById("registerEmailError");
  const passwordError = document.getElementById("registerPasswordError");
  const confirmError = document.getElementById("registerConfirmPasswordError");
  const alertEl = document.getElementById("registerAlert");
  const passwordRules = document.querySelectorAll("#passwordRules .password-rule");

  function checkPasswordRules(password) {
    const checks = {
      length: password.length >= 8,
      letter: /[A-Za-z]/.test(password),
      number: /\d/.test(password),
    };

    passwordRules.forEach((ruleEl) => {
      const ruleName = ruleEl.dataset.rule;
      ruleEl.classList.toggle("valid", Boolean(checks[ruleName]));
    });

    return checks.length && checks.letter && checks.number;
  }

  function validateNameField() {
    const fullName = nameInput.value.trim();
    if (!fullName) {
      setFieldError(nameInput, nameError, "Full name is required.");
      return false;
    }
    if (fullName.length < 2) {
      setFieldError(
        nameInput,
        nameError,
        "Full name must be at least 2 characters."
      );
      return false;
    }
    clearFieldError(nameInput, nameError);
    return true;
  }

  function validateEmailField() {
    const email = emailInput.value.trim();
    if (!email) {
      setFieldError(emailInput, emailError, "Email address is required.");
      return false;
    }
    if (!isValidEmail(email)) {
      setFieldError(
        emailInput,
        emailError,
        "Please enter a valid email address."
      );
      return false;
    }
    clearFieldError(emailInput, emailError);
    return true;
  }

  function validatePasswordField() {
    const password = passwordInput.value;
    const meetsRules = checkPasswordRules(password);

    if (!password) {
      setFieldError(passwordInput, passwordError, "Password is required.");
      return false;
    }
    if (!meetsRules) {
      setFieldError(
        passwordInput,
        passwordError,
        "Password must be at least 8 characters and include a letter and a number."
      );
      return false;
    }
    clearFieldError(passwordInput, passwordError);
    return true;
  }

  function validateConfirmPasswordField() {
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;

    if (!confirmPassword) {
      setFieldError(
        confirmInput,
        confirmError,
        "Please confirm your password."
      );
      return false;
    }
    if (confirmPassword !== password) {
      setFieldError(
        confirmInput,
        confirmError,
        "Passwords do not match."
      );
      return false;
    }
    clearFieldError(confirmInput, confirmError);
    return true;
  }

  nameInput.addEventListener("input", () => {
    if (nameInput.classList.contains("input-error")) validateNameField();
    hideFormAlert(alertEl);
  });

  emailInput.addEventListener("input", () => {
    if (emailInput.classList.contains("input-error")) validateEmailField();
    hideFormAlert(alertEl);
  });

  passwordInput.addEventListener("input", () => {
    checkPasswordRules(passwordInput.value);
    if (passwordInput.classList.contains("input-error")) validatePasswordField();
    if (confirmInput.value) validateConfirmPasswordField();
    hideFormAlert(alertEl);
  });

  confirmInput.addEventListener("input", () => {
    if (confirmInput.classList.contains("input-error") || confirmInput.value) {
      validateConfirmPasswordField();
    }
    hideFormAlert(alertEl);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideFormAlert(alertEl);

    const isNameValid = validateNameField();
    const isEmailValid = validateEmailField();
    const isPasswordValid = validatePasswordField();
    const isConfirmValid = validateConfirmPasswordField();

    if (!isNameValid || !isEmailValid || !isPasswordValid || !isConfirmValid) {
      showFormAlert(
        alertEl,
        "error",
        "Please resolve the errors below before creating your account."
      );
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    const originalLabel = submitButton ? submitButton.textContent : "";
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Creating account...";
    }

    try {
      const result = await window.ScheduleGeniusAPI.auth.register({
        fullName: nameInput.value.trim(),
        email: emailInput.value.trim(),
        password: passwordInput.value,
      });
      passwordInput.value = "";
      confirmInput.value = "";
      checkPasswordRules("");
      showFormAlert(
        alertEl,
        "success",
        result.email_confirmation_required
          ? "Account created. Check your email to confirm it, then log in."
          : "Account created. You can now log in."
      );
    } catch (error) {
      showFormAlert(alertEl, "error", error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    }
  });
}

/* ---------------------------
   Shared Subject Store (No Sensitive Data)
   --------------------------- */
let cachedSubjects = [];
let cachedTasks = [];

function loadSubjects() {
  return cachedSubjects;
}

function setSubjectsData(subjects) {
  if (!Array.isArray(subjects)) {
    throw new TypeError("The subject response must be an array.");
  }
  cachedSubjects = subjects;
  return cachedSubjects;
}

function setTasksData(tasks) {
  if (!Array.isArray(tasks)) {
    throw new TypeError("The task response must be an array.");
  }
  cachedTasks = tasks;
  return cachedTasks;
}

function upsertSubjectData(subject) {
  const subjects = loadSubjects();
  const exists = subjects.some((item) => item.id === subject.id);
  return setSubjectsData(
    exists
      ? subjects.map((item) => (item.id === subject.id ? subject : item))
      : [...subjects, subject]
  );
}

function upsertTaskData(task) {
  const tasks = loadTasks();
  const exists = tasks.some((item) => item.id === task.id);
  return setTasksData(
    exists ? tasks.map((item) => (item.id === task.id ? task : item)) : [...tasks, task]
  );
}

function taskApiPayload(task) {
  const matchingSubject = loadSubjects().find(
    (subject) => subject.name === task.subject
  );
  return {
    title: task.title,
    description: task.description,
    subject: task.subject,
    subject_id: task.subjectId || (matchingSubject && matchingSubject.id) || null,
    type: task.type,
    priority: task.priority,
    startDate: task.startDate || "",
    deadline: task.deadline,
    duration: Number(task.duration),
    status: task.status,
  };
}

/* ---------------------------
   Shared Task Store (No Sensitive Data)
   --------------------------- */
function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function offsetDateISO(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return "—";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isTaskOverdue(task) {
  if (!task || task.status === "Completed" || !task.deadline) return false;
  return task.deadline < getTodayISO();
}

function loadTasks() {
  return cachedTasks;
}

/* ---------------------------
   Step 1A: Tasks ready for scheduling
   --------------------------- */
function prepareTasksForScheduling() {
  const priorityRank = { High: 1, Medium: 2, Low: 3 };

  return loadTasks()
    .filter((task) => task && task.status !== "Completed")
    .sort((a, b) => {
      const aOverdue = isTaskOverdue(a);
      const bOverdue = isTaskOverdue(b);
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;

      const aDeadline = typeof a.deadline === "string" ? a.deadline : "";
      const bDeadline = typeof b.deadline === "string" ? b.deadline : "";
      if (aDeadline !== bDeadline) {
        if (!aDeadline) return 1;
        if (!bDeadline) return -1;
        return aDeadline.localeCompare(bDeadline);
      }

      const aRank = priorityRank[a.priority] ?? 9;
      const bRank = priorityRank[b.priority] ?? 9;
      return aRank - bRank;
    });
}

/* ---------------------------
   Step 1B: Seven-day scheduling calendar
   --------------------------- */
function prepareSchedulingDays() {
  const readAvailability =
    typeof window.getAiAvailability === "function" ? window.getAiAvailability : null;
  if (!readAvailability) return [];

  const availability = readAvailability();
  if (
    !availability ||
    !Array.isArray(availability.days) ||
    availability.days.length === 0 ||
    typeof availability.startTime !== "string" ||
    typeof availability.endTime !== "string" ||
    availability.startTime >= availability.endTime ||
    !Number.isFinite(availability.sessionDuration) ||
    !Number.isFinite(availability.breakDuration) ||
    !Number.isFinite(availability.maxDailyHours)
  ) {
    return [];
  }

  const selectedDays = new Set(availability.days);
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = getTodayISO();
  const preparedDays = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const date = offset === 0 ? today : offsetDateISO(offset);
    const parts = date.split("-");
    if (parts.length !== 3) continue;

    const calendarDate = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );
    if (Number.isNaN(calendarDate.getTime())) continue;

    const dayName = weekdayNames[calendarDate.getDay()];
    if (!selectedDays.has(dayName)) continue;

    preparedDays.push({
      date,
      dayName,
      startTime: availability.startTime,
      endTime: availability.endTime,
      sessionDuration: availability.sessionDuration,
      breakDuration: availability.breakDuration,
      maxDailyHours: availability.maxDailyHours,
    });
  }

  return preparedDays;
}

/* ---------------------------
   Step 2A: Daily study and break slots
   --------------------------- */
function prepareDailyTimeSlots() {
  function toMinutes(timeValue) {
    if (typeof timeValue !== "string") return NaN;
    const match = /^(\d{1,2}):(\d{2})$/.exec(timeValue.trim());
    if (!match) return NaN;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return NaN;
    return hours * 60 + minutes;
  }

  function toTime(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function buildSlots(day) {
    const windowStart = toMinutes(day.startTime);
    const windowEnd = toMinutes(day.endTime);
    const sessionMinutes = Math.floor(Number(day.sessionDuration));
    const breakMinutes = Math.floor(Number(day.breakDuration));
    const maxStudyMinutes = Math.floor(Number(day.maxDailyHours) * 60);

    if (
      !Number.isFinite(windowStart) ||
      !Number.isFinite(windowEnd) ||
      windowEnd <= windowStart ||
      !Number.isFinite(sessionMinutes) ||
      sessionMinutes <= 0 ||
      !Number.isFinite(breakMinutes) ||
      breakMinutes < 0 ||
      !Number.isFinite(maxStudyMinutes) ||
      maxStudyMinutes <= 0
    ) {
      return [];
    }

    const slots = [];
    let cursor = windowStart;
    let studyUsed = 0;

    while (cursor < windowEnd && studyUsed < maxStudyMinutes) {
      const studyLength = Math.min(
        sessionMinutes,
        windowEnd - cursor,
        maxStudyMinutes - studyUsed
      );
      if (studyLength <= 0) break;

      const studyEnd = cursor + studyLength;
      slots.push({
        type: "Study",
        startTime: toTime(cursor),
        endTime: toTime(studyEnd),
        durationMinutes: studyLength,
      });

      cursor = studyEnd;
      studyUsed += studyLength;

      if (cursor >= windowEnd || studyUsed >= maxStudyMinutes) break;

      if (breakMinutes === 0) continue;

      const breakEnd = cursor + breakMinutes;
      const studyAfterBreak = Math.min(
        sessionMinutes,
        windowEnd - breakEnd,
        maxStudyMinutes - studyUsed
      );
      if (studyAfterBreak <= 0) break;

      slots.push({
        type: "Break",
        startTime: toTime(cursor),
        endTime: toTime(breakEnd),
        durationMinutes: breakMinutes,
      });
      cursor = breakEnd;
    }

    return slots;
  }

  const days = prepareSchedulingDays();
  if (!Array.isArray(days)) return [];

  return days.map((day) => ({
    date: day.date,
    dayName: day.dayName,
    slots: buildSlots(day),
  }));
}

/* ---------------------------
   Step 2B: Assign tasks to study slots
   --------------------------- */
function assignTasksToSlots() {
  function parseISODate(dateValue) {
    if (typeof dateValue !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
      return null;
    }

    const date = new Date(`${dateValue}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === dateValue
      ? dateValue
      : null;
  }

  function parseTime(timeValue) {
    if (typeof timeValue !== "string") return NaN;
    const match = /^(\d{1,2}):(\d{2})$/.exec(timeValue.trim());
    if (!match) return NaN;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return NaN;
    return hours * 60 + minutes;
  }

  function formatTime(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  const tasks = prepareTasksForScheduling();
  const preparedDays = prepareDailyTimeSlots();
  const days = (Array.isArray(preparedDays) ? preparedDays : []).map((day) => ({
    ...day,
    slots: Array.isArray(day.slots) ? day.slots.map((slot) => ({ ...slot })) : [],
  }));
  const taskProgress = (Array.isArray(tasks) ? tasks : []).map((task) => {
    const rawDuration = task && task.duration;
    const durationHours =
      typeof rawDuration === "number" ||
      (typeof rawDuration === "string" && rawDuration.trim() !== "")
        ? Number(rawDuration)
        : NaN;
    const convertedMinutes = durationHours * 60;
    const totalMinutes =
      Number.isFinite(durationHours) &&
      durationHours > 0 &&
      Number.isFinite(convertedMinutes)
        ? Math.ceil(convertedMinutes)
        : null;
    const startDate =
      task && task.startDate !== undefined && task.startDate !== ""
        ? parseISODate(task.startDate)
        : null;
    const deadline =
      task && task.deadline !== undefined && task.deadline !== ""
        ? parseISODate(task.deadline)
        : null;
    const hasStartDate = Boolean(task && task.startDate !== undefined && task.startDate !== "");
    const hasDeadline = Boolean(task && task.deadline !== undefined && task.deadline !== "");
    const invalidDateRange =
      (hasStartDate && !startDate) ||
      (hasDeadline && !deadline) ||
      (startDate && deadline && startDate > deadline);

    return {
      task,
      totalMinutes,
      remainingMinutes: totalMinutes,
      sessions: [],
      invalidReason:
        totalMinutes === null
          ? "invalid-duration"
          : invalidDateRange
            ? "invalid-date-range"
            : null,
    };
  });

  const orderedSlots = [];
  days.forEach((day) => {
    day.slots.forEach((slot) => {
      if (slot.type === "Study") {
        orderedSlots.push({ day, slot });
      }
    });
  });
  orderedSlots.sort((a, b) => {
    const dateOrder = String(a.day.date || "").localeCompare(String(b.day.date || ""));
    if (dateOrder !== 0) return dateOrder;
    return String(a.slot.startTime || "").localeCompare(String(b.slot.startTime || ""));
  });

  const occupiedSlots = new Set();
  taskProgress.forEach((progress) => {
    if (progress.invalidReason) return;

    orderedSlots.forEach(({ day, slot }) => {
      if (progress.remainingMinutes <= 0) return;
      if (occupiedSlots.has(slot)) return;

      const slotDate = parseISODate(day.date);
      const slotStart = parseTime(slot.startTime);
      const slotDuration = Number(slot.durationMinutes);
      if (
        !slotDate ||
        !Number.isFinite(slotStart) ||
        !Number.isFinite(slotDuration) ||
        slotDuration <= 0 ||
        (progress.task.startDate && slotDate < progress.task.startDate) ||
        (progress.task.deadline && slotDate > progress.task.deadline)
      ) {
        return;
      }

      const assignedMinutes = Math.min(progress.remainingMinutes, Math.floor(slotDuration));
      if (assignedMinutes <= 0) return;

      const endTime = formatTime(slotStart + assignedMinutes);
      slot.durationMinutes = assignedMinutes;
      slot.endTime = endTime;
      slot.taskId = progress.task.id;
      slot.taskTitle = progress.task.title;
      slot.taskSubject = progress.task.subject;
      occupiedSlots.add(slot);
      progress.remainingMinutes -= assignedMinutes;
      progress.sessions.push({
        date: day.date,
        startTime: slot.startTime,
        endTime,
        durationMinutes: assignedMinutes,
      });
    });
  });

  const scheduledTasks = [];
  const unscheduledTasks = [];
  taskProgress.forEach((progress) => {
    const taskDetails = {
      ...progress.task,
      scheduledMinutes: progress.totalMinutes === null
        ? progress.sessions.reduce((total, session) => total + session.durationMinutes, 0)
        : progress.totalMinutes - progress.remainingMinutes,
      remainingDurationMinutes: progress.remainingMinutes,
      remainingDurationHours:
        progress.remainingMinutes === null ? null : progress.remainingMinutes / 60,
      sessions: progress.sessions,
    };

    if (progress.sessions.length > 0) scheduledTasks.push(taskDetails);
    if (progress.remainingMinutes === null || progress.remainingMinutes > 0) {
      unscheduledTasks.push({
        ...taskDetails,
        unscheduledReason:
          progress.invalidReason ||
          (progress.sessions.length > 0
            ? "insufficient-available-slots"
            : "no-eligible-slots"),
      });
    }
  });

  const totalScheduledMinutes = scheduledTasks.reduce(
    (total, task) => total + task.scheduledMinutes,
    0
  );

  return { days, scheduledTasks, unscheduledTasks, totalScheduledMinutes };
}

/* ---------------------------
   Step 2C: Generate complete study schedule
   --------------------------- */
function generateStudySchedule() {
  const schedule = assignTasksToSlots();
  const scheduledTasks = Array.isArray(schedule.scheduledTasks)
    ? schedule.scheduledTasks
    : [];
  const unscheduledTasks = Array.isArray(schedule.unscheduledTasks)
    ? schedule.unscheduledTasks
    : [];
  const totalScheduledMinutes = Number.isFinite(schedule.totalScheduledMinutes)
    ? schedule.totalScheduledMinutes
    : 0;
  const totalSessionCount = scheduledTasks.reduce(
    (total, task) => total + (Array.isArray(task.sessions) ? task.sessions.length : 0),
    0
  );
  const fullyScheduledTaskCount = scheduledTasks.filter(
    (task) => task.remainingDurationMinutes === 0
  ).length;

  return {
    days: Array.isArray(schedule.days) ? schedule.days : [],
    scheduledTasks,
    unscheduledTasks,
    totalScheduledMinutes,
    totalScheduledHours: totalScheduledMinutes / 60,
    totalSessionCount,
    fullyScheduledTaskCount,
    partiallyOrCompletelyUnscheduledTaskCount: unscheduledTasks.length,
    generationDate: getTodayISO(),
  };
}

/* ---------------------------
   Step 2D: Validate and report schedule
   --------------------------- */
function validateStudySchedule(schedule = generateStudySchedule()) {
  function toMinutes(timeValue) {
    if (typeof timeValue !== "string") return NaN;
    const match = /^(\d{1,2}):(\d{2})$/.exec(timeValue.trim());
    if (!match) return NaN;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return NaN;
    return hours * 60 + minutes;
  }

  const errors = [];
  const days = schedule && Array.isArray(schedule.days) ? schedule.days : [];
  const scheduledTasks =
    schedule && Array.isArray(schedule.scheduledTasks) ? schedule.scheduledTasks : [];
  const unscheduledTasks =
    schedule && Array.isArray(schedule.unscheduledTasks) ? schedule.unscheduledTasks : [];
  if (!schedule || typeof schedule !== "object") {
    errors.push({
      code: "invalid-schedule",
      message: "A schedule object is required for validation.",
    });
  }

  const fullyScheduledTasks = scheduledTasks.filter(
    (task) => task && task.remainingDurationMinutes === 0
  );
  const partiallyScheduledTasks = scheduledTasks.filter(
    (task) =>
      task &&
      Array.isArray(task.sessions) &&
      task.sessions.length > 0 &&
      Number.isFinite(task.remainingDurationMinutes) &&
      task.remainingDurationMinutes > 0
  );
  const completelyUnscheduledTasks = unscheduledTasks.filter(
    (task) => !task || !Array.isArray(task.sessions) || task.sessions.length === 0
  );
  const availableSlotsByKey = new Map();
  prepareDailyTimeSlots().forEach((day) => {
    day.slots.forEach((slot) => {
      if (slot.type === "Study") {
        availableSlotsByKey.set(`${day.date}|${slot.startTime}`, slot);
      }
    });
  });

  const sessions = [];
  const slotViolations = [];
  days.forEach((day) => {
    if (!day || !Array.isArray(day.slots)) return;

    day.slots.forEach((slot) => {
      if (
        !slot ||
        slot.type !== "Study" ||
        (slot.taskId === undefined &&
          slot.taskTitle === undefined &&
          slot.taskSubject === undefined)
      ) {
        return;
      }

      const start = toMinutes(slot.startTime);
      const end = toMinutes(slot.endTime);
      const declaredDuration = Number(slot.durationMinutes);
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        end <= start
      ) {
        slotViolations.push({
          date: day.date,
          taskId: slot.taskId,
          taskTitle: slot.taskTitle,
          message: "The assigned session has invalid time values.",
        });
        return;
      }

      const actualDuration = end - start;
      sessions.push({
        date: day.date,
        start,
        end,
        taskId: slot.taskId,
        taskTitle: slot.taskTitle,
        durationMinutes: actualDuration,
      });
      if (
        !Number.isFinite(declaredDuration) ||
        declaredDuration <= 0 ||
        actualDuration !== declaredDuration
      ) {
        slotViolations.push({
          date: day.date,
          taskId: slot.taskId,
          taskTitle: slot.taskTitle,
          message: "The assigned session has an invalid or inconsistent duration.",
        });
        return;
      }

      const availableSlot = availableSlotsByKey.get(`${day.date}|${slot.startTime}`);
      const availableEnd = availableSlot ? toMinutes(availableSlot.endTime) : NaN;
      if (
        !availableSlot ||
        !Number.isFinite(availableEnd) ||
        declaredDuration > Number(availableSlot.durationMinutes) ||
        end > availableEnd
      ) {
        slotViolations.push({
          date: day.date,
          taskId: slot.taskId,
          taskTitle: slot.taskTitle,
          message: "The assigned session exceeds or does not match an available Study slot.",
        });
        return;
      }
    });
  });

  const overlappingSessions = [];
  const orderedSessions = sessions.slice().sort((a, b) => {
    const dateOrder = String(a.date || "").localeCompare(String(b.date || ""));
    return dateOrder || a.start - b.start;
  });
  orderedSessions.forEach((session, index) => {
    for (let nextIndex = index + 1; nextIndex < orderedSessions.length; nextIndex += 1) {
      const nextSession = orderedSessions[nextIndex];
      if (nextSession.date !== session.date || nextSession.start >= session.end) break;
      overlappingSessions.push({
        date: session.date,
        firstTaskId: session.taskId,
        firstTaskTitle: session.taskTitle,
        secondTaskId: nextSession.taskId,
        secondTaskTitle: nextSession.taskTitle,
      });
    }
  });

  overlappingSessions.forEach((overlap) => {
    errors.push({
      code: "overlapping-sessions",
      message: `Study sessions overlap on ${overlap.date}.`,
      ...overlap,
    });
  });
  slotViolations.forEach((violation) => {
    errors.push({
      code: "slot-capacity",
      ...violation,
    });
  });

  const totalScheduledMinutes = sessions.reduce(
    (total, session) => total + session.durationMinutes,
    0
  );
  if (
    schedule &&
    Number.isFinite(schedule.totalScheduledMinutes) &&
    schedule.totalScheduledMinutes !== totalScheduledMinutes
  ) {
    errors.push({
      code: "scheduled-total-mismatch",
      message: "The reported scheduled minutes do not match the assigned Study slots.",
      reportedMinutes: schedule.totalScheduledMinutes,
      actualMinutes: totalScheduledMinutes,
    });
  }

  return {
    isValid: errors.length === 0,
    isComplete: errors.length === 0 && unscheduledTasks.length === 0,
    fullyScheduledTasks,
    partiallyScheduledTasks,
    unscheduledTasks,
    completelyUnscheduledTasks,
    overlappingSessions,
    slotViolations,
    errors,
    summary: {
      dayCount: days.length,
      fullyScheduledTaskCount: fullyScheduledTasks.length,
      partiallyScheduledTaskCount: partiallyScheduledTasks.length,
      unscheduledTaskCount: unscheduledTasks.length,
      completelyUnscheduledTaskCount: completelyUnscheduledTasks.length,
      totalSessionCount: sessions.length,
      totalScheduledMinutes,
      totalScheduledHours: totalScheduledMinutes / 60,
      overlapCount: overlappingSessions.length,
      slotViolationCount: slotViolations.length,
    },
  };
}

/* ---------------------------
   Step 2E: Summarize study schedule
   --------------------------- */
function getStudyScheduleSummary(schedule, validationResults) {
  const scheduledTasks =
    schedule && Array.isArray(schedule.scheduledTasks) ? schedule.scheduledTasks : [];
  const unscheduledTasks =
    validationResults && Array.isArray(validationResults.unscheduledTasks)
      ? validationResults.unscheduledTasks
      : schedule && Array.isArray(schedule.unscheduledTasks)
        ? schedule.unscheduledTasks
        : [];
  const fullyScheduledTasks =
    validationResults && Array.isArray(validationResults.fullyScheduledTasks)
      ? validationResults.fullyScheduledTasks
      : scheduledTasks.filter(
          (task) => task && task.remainingDurationMinutes === 0
        );
  const partiallyScheduledTasks =
    validationResults && Array.isArray(validationResults.partiallyScheduledTasks)
      ? validationResults.partiallyScheduledTasks
      : scheduledTasks.filter(
          (task) =>
            task &&
            Array.isArray(task.sessions) &&
            task.sessions.length > 0 &&
            Number.isFinite(task.remainingDurationMinutes) &&
            task.remainingDurationMinutes > 0
        );
  const completelyUnscheduledTasks =
    validationResults && Array.isArray(validationResults.completelyUnscheduledTasks)
      ? validationResults.completelyUnscheduledTasks
      : unscheduledTasks.filter(
          (task) => !task || !Array.isArray(task.sessions) || task.sessions.length === 0
        );
  const totalScheduledMinutes =
    schedule && Number.isFinite(schedule.totalScheduledMinutes)
      ? schedule.totalScheduledMinutes
      : scheduledTasks.reduce(
          (total, task) =>
            total +
            (Number.isFinite(task && task.scheduledMinutes)
              ? task.scheduledMinutes
              : Array.isArray(task && task.sessions)
                ? task.sessions.reduce(
                    (sessionTotal, session) =>
                      sessionTotal +
                      (Number.isFinite(session && session.durationMinutes)
                        ? session.durationMinutes
                        : 0),
                    0
                  )
                : 0),
          0
        );
  const totalSessionCount =
    schedule && Number.isFinite(schedule.totalSessionCount)
      ? schedule.totalSessionCount
      : scheduledTasks.reduce(
          (total, task) =>
            total + (Array.isArray(task && task.sessions) ? task.sessions.length : 0),
          0
        );
  const validationErrorCount =
    validationResults && Array.isArray(validationResults.errors)
      ? validationResults.errors.length
      : 0;

  return {
    totalScheduledTaskCount: scheduledTasks.length,
    fullyScheduledTaskCount: fullyScheduledTasks.length,
    partiallyScheduledTaskCount: partiallyScheduledTasks.length,
    unscheduledTaskCount: unscheduledTasks.length,
    completelyUnscheduledTaskCount: completelyUnscheduledTasks.length,
    totalScheduledStudyHours: totalScheduledMinutes / 60,
    totalStudySessionCount: totalSessionCount,
    validationErrorCount,
  };
}

/* ---------------------------
   Step 2F: Build complete schedule report
   --------------------------- */
function buildStudyScheduleReport() {
  const schedule = generateStudySchedule();
  const validationResults = validateStudySchedule(schedule);
  const summary = getStudyScheduleSummary(schedule, validationResults);

  return { schedule, validationResults, summary };
}

function initSidebarDrawer() {
  const sidebar = document.getElementById("dashboardSidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const sidebarToggle = document.getElementById("sidebarToggle");
  const sidebarCloseBtn = document.getElementById("sidebarCloseBtn");

  if (!sidebar) return { setSidebarOpen: () => {} };

  function setSidebarOpen(isOpen) {
    sidebar.classList.toggle("open", isOpen);
    if (sidebarOverlay) sidebarOverlay.hidden = !isOpen;
    sidebarToggle?.setAttribute("aria-expanded", String(isOpen));
    document.body.style.overflow = isOpen ? "hidden" : "";
  }

  sidebarToggle?.addEventListener("click", () => {
    setSidebarOpen(!sidebar.classList.contains("open"));
  });
  sidebarCloseBtn?.addEventListener("click", () => setSidebarOpen(false));
  sidebarOverlay?.addEventListener("click", () => setSidebarOpen(false));

  window.addEventListener("resize", () => {
    if (window.innerWidth > 992 && sidebar.classList.contains("open")) {
      setSidebarOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebar.classList.contains("open")) {
      setSidebarOpen(false);
    }
  });

  return { setSidebarOpen };
}

/* ---------------------------
   Student Dashboard Logic
   --------------------------- */
function initDashboard() {
  const sidebar = document.getElementById("dashboardSidebar");
  const overviewView = document.getElementById("view-overview");
  if (!sidebar || !overviewView) return;

  const { setSidebarOpen } = initSidebarDrawer();
  const sidebarLinks = document.querySelectorAll(".sidebar-link[data-view]");
  const views = document.querySelectorAll(".dash-view");
  const dateEl = document.getElementById("dashboardCurrentDate");
  const toastEl = document.getElementById("dashboardToast");

  const notifBtn = document.getElementById("notificationBtn");
  const notifMenu = document.getElementById("notificationMenu");
  const notifDot = document.getElementById("notifDot");
  const markNotifReadBtn = document.getElementById("markNotifReadBtn");
  const profileBtn = document.getElementById("profileBtn");
  const profileMenu = document.getElementById("profileMenu");

  const modal = document.getElementById("dashActionModal");
  const modalBadge = document.getElementById("dashModalBadge");
  const modalTitle = document.getElementById("dashModalTitle");
  const modalBody = document.getElementById("dashModalBody");
  const closeModalBtn = document.getElementById("closeDashModal");

  let toastTimer = null;

  // Dashboard preview sessions remain separate from persisted tasks.
  const dashState = {
    subjects: loadSubjects(),
    tasks: loadTasks(),
    todaySessions: [
      {
        id: "s1",
        subject: "Data Structures & Algorithms",
        topic: "Tree Traversal & Graph Review",
        time: "09:00 AM - 10:30 AM",
        hours: 1.5,
        priority: "High",
        completed: true,
      },
      {
        id: "s2",
        subject: "Linear Algebra",
        topic: "Eigenvalues & Matrix Diagonalization",
        time: "11:00 AM - 12:30 PM",
        hours: 1.5,
        priority: "High",
        completed: true,
      },
      {
        id: "s3",
        subject: "Database Systems",
        topic: "SQL Normalization & Indexing Practice",
        time: "02:30 PM - 04:00 PM",
        hours: 1.5,
        priority: "Medium",
        completed: false,
      },
      {
        id: "s4",
        subject: "Technical Writing",
        topic: "Draft Research Lab Abstract",
        time: "05:00 PM - 06:00 PM",
        hours: 1.0,
        priority: "Low",
        completed: false,
      },
    ],
    priorWeekHours: 15.5,
  };

  // Current Date Display
  if (dateEl) {
    dateEl.textContent = new Date().toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  // View Switching
  function switchView(viewName) {
    views.forEach((viewEl) => {
      const isMatch = viewEl.id === `view-${viewName}`;
      viewEl.hidden = !isMatch;
      viewEl.classList.toggle("active", isMatch);
    });

    sidebarLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.view === viewName);
    });

    if (sidebar.classList.contains("open")) {
      setSidebarOpen(false);
    }
  }

  // Support deep linking like dashboard.html?view=tasks from subjects.html
  const requestedView = new URLSearchParams(window.location.search).get("view");
  if (requestedView && document.getElementById(`view-${requestedView}`)) {
    switchView(requestedView);
  }

  sidebarLinks.forEach((link) => {
    link.addEventListener("click", () => {
      if (link.dataset.view) {
        switchView(link.dataset.view);
      }
    });
  });

  document.querySelectorAll("[data-jump-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetView = btn.dataset.jumpView;
      if (targetView) {
        switchView(targetView);
        if (profileMenu) profileMenu.hidden = true;
        profileBtn?.setAttribute("aria-expanded", "false");
      }
    });
  });

  // Topbar Popovers (Notifications & Profile)
  function closePopovers() {
    if (notifMenu) notifMenu.hidden = true;
    if (profileMenu) profileMenu.hidden = true;
    notifBtn?.setAttribute("aria-expanded", "false");
    profileBtn?.setAttribute("aria-expanded", "false");
  }

  notifBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    const shouldOpen = notifMenu.hidden;
    closePopovers();
    notifMenu.hidden = !shouldOpen;
    notifBtn.setAttribute("aria-expanded", String(shouldOpen));
  });

  profileBtn?.addEventListener("click", (event) => {
    event.stopPropagation();
    const shouldOpen = profileMenu.hidden;
    closePopovers();
    profileMenu.hidden = !shouldOpen;
    profileBtn.setAttribute("aria-expanded", String(shouldOpen));
  });

  markNotifReadBtn?.addEventListener("click", () => {
    if (notifDot) notifDot.hidden = true;
    closePopovers();
    showToast("All notifications marked as read.");
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".topbar-popover-wrap")) {
      closePopovers();
    }
  });

  // Modal Helpers
  function openDashModal(badgeText, titleText, bodyHtml) {
    if (!modal) return;
    modalBadge.textContent = badgeText;
    modalTitle.textContent = titleText;
    modalBody.innerHTML = bodyHtml;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    closeModalBtn?.focus();
  }

  function closeDashModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  closeModalBtn?.addEventListener("click", closeDashModal);
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) closeDashModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (modal && !modal.hidden) {
        closeDashModal();
      } else if (sidebar.classList.contains("open")) {
        setSidebarOpen(false);
      } else {
        closePopovers();
      }
    }
  });

  // Render Functions (Keeping All Stats & Views Consistent)
  function renderStatsAndProgress() {
    const todayTotal = dashState.todaySessions.length;
    const todayCompleted = dashState.todaySessions.filter((s) => s.completed).length;
    const todayPending = todayTotal - todayCompleted;

    const completedTodayHours = dashState.todaySessions
      .filter((s) => s.completed)
      .reduce((sum, s) => sum + s.hours, 0);

    const taskPendingCount = dashState.tasks.filter((t) => t.status === "Pending").length;
    const taskInProgressCount = dashState.tasks.filter((t) => t.status === "In Progress").length;
    const taskCompletedCount = dashState.tasks.filter((t) => t.status === "Completed").length;
    const taskOverdueCount = dashState.tasks.filter((t) => isTaskOverdue(t)).length;

    const totalPending = taskPendingCount;
    const totalCompleted = taskCompletedCount + todayCompleted;
    const totalStudyHours = dashState.priorWeekHours + completedTodayHours;
    const percent = todayTotal > 0 ? Math.round((todayCompleted / todayTotal) * 100) : 0;

    const totalSubjectsEl = document.getElementById("statTotalSubjects");
    const pendingEl = document.getElementById("statPendingTasks");
    const pendingSubEl = document.getElementById("statPendingSub");
    const completedEl = document.getElementById("statCompletedTasks");
    const completedSubEl = document.getElementById("statCompletedSub");
    const hoursEl = document.getElementById("statStudyHours");

    if (totalSubjectsEl) totalSubjectsEl.textContent = String(dashState.subjects.length);
    if (pendingEl) pendingEl.textContent = String(totalPending);
    if (pendingSubEl) {
      pendingSubEl.textContent = `${taskInProgressCount} in progress · ${taskOverdueCount} overdue`;
    }
    if (completedEl) completedEl.textContent = String(totalCompleted);
    if (completedSubEl) {
      completedSubEl.textContent = `${todayCompleted} sessions today · ${taskCompletedCount} tasks done`;
    }
    if (hoursEl) hoursEl.textContent = `${totalStudyHours.toFixed(1)} hrs`;

    const badgeEl = document.getElementById("todaySessionBadge");
    const progressTextEl = document.getElementById("dashProgressText");
    const progressBarEl = document.getElementById("dashProgressBar");
    const progressWrapEl = document.getElementById("dashProgressWrap");

    if (badgeEl) badgeEl.textContent = `${todayCompleted} / ${todayTotal} Done`;
    if (progressTextEl) progressTextEl.textContent = `${percent}%`;
    if (progressBarEl) progressBarEl.style.width = `${percent}%`;
    if (progressWrapEl) progressWrapEl.setAttribute("aria-valuenow", String(percent));

    renderWeeklyChart(completedTodayHours, totalStudyHours);
    renderProgressInsights(totalCompleted, totalPending + todayPending, totalStudyHours, percent);
  }

  function createSessionElement(session, allowToggle) {
    const li = document.createElement("li");
    li.className = `session-item${session.completed ? " completed" : ""}`;

    if (allowToggle) {
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-pressed", String(session.completed));
    }

    const statusClass = session.completed ? "priority-done" : "priority-medium";
    const statusText = session.completed ? "Completed" : "Scheduled";

    li.innerHTML = `
      <div class="schedule-left">
        <span class="task-checkbox" aria-hidden="true">${session.completed ? "&#10003;" : ""}</span>
        <div class="task-info">
          <span class="task-title"></span>
          <span class="task-time"></span>
        </div>
      </div>
      <div class="session-meta">
        <span class="duration-badge"></span>
        <span class="priority-pill ${statusClass}">${statusText}</span>
      </div>
    `;

    li.querySelector(".task-title").textContent = `${session.subject}: ${session.topic}`;
    li.querySelector(".task-time").textContent = session.time;
    li.querySelector(".duration-badge").textContent = `${session.hours.toFixed(1)} hr`;

    if (allowToggle) {
      const handleToggle = () => {
        session.completed = !session.completed;
        renderAllDashboardViews();
      };
      li.addEventListener("click", handleToggle);
      li.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleToggle();
        }
      });
    }

    return li;
  }

  function renderTodaySchedule() {
    const listEl = document.getElementById("todayScheduleList");
    const allTasksEl = document.getElementById("allTasksList");
    const aiPreviewEl = document.getElementById("aiPreviewScheduleList");

    if (listEl) {
      listEl.innerHTML = "";
      dashState.todaySessions.forEach((session) => {
        listEl.appendChild(createSessionElement(session, true));
      });
    }

    if (allTasksEl) {
      allTasksEl.innerHTML = "";
      dashState.todaySessions.forEach((session) => {
        allTasksEl.appendChild(createSessionElement(session, true));
      });
    }

    if (aiPreviewEl) {
      aiPreviewEl.innerHTML = "";
      const priorityRank = { High: 1, Medium: 2, Low: 3 };
      const sorted = [...dashState.todaySessions].sort(
        (a, b) => (priorityRank[a.priority] || 9) - (priorityRank[b.priority] || 9)
      );
      sorted.forEach((session) => {
        aiPreviewEl.appendChild(createSessionElement(session, false));
      });
    }
  }

  function renderDeadlines() {
    const listEl = document.getElementById("upcomingDeadlinesList");
    if (!listEl) return;

    const upcoming = dashState.tasks
      .filter((t) => t.status !== "Completed")
      .sort((a, b) => (a.deadline || "").localeCompare(b.deadline || ""))
      .slice(0, 4);

    listEl.innerHTML = "";
    if (upcoming.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "deadline-item";
      emptyLi.innerHTML = `<p class="deadline-meta">No upcoming pending deadlines. All caught up!</p>`;
      listEl.appendChild(emptyLi);
      return;
    }

    upcoming.forEach((item) => {
      const li = document.createElement("li");
      li.className = "deadline-item";

      const overdue = isTaskOverdue(item);
      const priorityClass =
        item.priority === "High"
          ? "priority-high"
          : item.priority === "Medium"
          ? "priority-medium"
          : "priority-low";

      li.innerHTML = `
        <div>
          <p class="deadline-title"></p>
          <p class="deadline-meta"></p>
        </div>
        <span class="priority-pill ${priorityClass}"></span>
      `;

      li.querySelector(".deadline-title").textContent = item.title;
      li.querySelector(".deadline-meta").textContent = `${item.subject} · ${item.type} · ${
        overdue ? "Overdue (" : "Due "
      }${formatDisplayDate(item.deadline)}${overdue ? ")" : ""}`;
      li.querySelector(".priority-pill").textContent = overdue ? "Overdue" : item.priority;
      if (overdue) {
        li.querySelector(".priority-pill").className = "priority-pill priority-high";
      }
      listEl.appendChild(li);
    });
  }

  function renderWeeklyChart(completedTodayHours, totalStudyHours) {
    const chartEl = document.getElementById("weeklyProgressChart");
    const totalEl = document.getElementById("weeklyChartTotal");
    if (!chartEl) return;

    if (totalEl) totalEl.textContent = `${totalStudyHours.toFixed(1)} hrs`;

    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const todayIndex = (new Date().getDay() + 6) % 7;
    const nonTodayDistribution = [3.5, 3.0, 3.5, 2.5, 1.5, 1.5]; // sums to 15.5 hrs
    let distIdx = 0;

    const dailyHours = dayNames.map((name, idx) => {
      if (idx === todayIndex) {
        return { name, hours: completedTodayHours, isToday: true };
      }
      const val = nonTodayDistribution[distIdx] ?? 0;
      distIdx += 1;
      return { name, hours: val, isToday: false };
    });

    const maxScale = 5.5;
    chartEl.innerHTML = "";

    dailyHours.forEach((day) => {
      const heightPct = Math.min(100, Math.round((day.hours / maxScale) * 100));
      const col = document.createElement("div");
      col.className = `chart-col${day.isToday ? " today" : ""}`;

      col.innerHTML = `
        <span class="chart-hours">${day.hours.toFixed(1)}h</span>
        <div class="chart-bar-track" title="${day.name}: ${day.hours.toFixed(1)} hrs">
          <div class="chart-bar-fill" style="height: ${Math.max(heightPct, 6)}%;"></div>
        </div>
        <span class="chart-day">${day.isToday ? "Today" : day.name}</span>
      `;

      chartEl.appendChild(col);
    });
  }

  function renderSubjectsAndCalendar() {
    const subjectsGrid = document.getElementById("subjectsListGrid");
    if (subjectsGrid) {
      subjectsGrid.innerHTML = "";
      dashState.subjects.forEach((subj) => {
        const card = document.createElement("article");
        card.className = "subject-card";
        card.innerHTML = `
          <span class="subject-code"></span>
          <h3 class="subject-name"></h3>
          <p class="subject-hours"></p>
        `;
        card.querySelector(".subject-code").textContent = subj.code;
        card.querySelector(".subject-name").textContent = subj.name;
        card.querySelector(".subject-hours").textContent = `${subj.hoursPerWeek.toFixed(1)} study hrs / week`;
        subjectsGrid.appendChild(card);
      });
    }

    const calendarGrid = document.getElementById("calendarWeekGrid");
    if (calendarGrid) {
      const sampleWeek = [
        { day: "Monday", items: ["09:00 AM · Data Structures", "02:00 PM · Linear Algebra"] },
        { day: "Tuesday", items: ["10:30 AM · Database Systems", "04:00 PM · Operating Systems"] },
        { day: "Wednesday", items: ["09:00 AM · Algorithms Review", "03:00 PM · Technical Writing"] },
        { day: "Thursday", items: ["11:00 AM · Linear Algebra Lab", "05:00 PM · Database Practice"] },
        { day: "Friday", items: ["09:00 AM · Data Structures", "02:30 PM · Database Systems"] },
        { day: "Weekend", items: ["Flexible Catch-up & Exam Prep"] },
      ];
      calendarGrid.innerHTML = "";
      sampleWeek.forEach((entry) => {
        const card = document.createElement("div");
        card.className = "calendar-day-card";
        const heading = document.createElement("h3");
        heading.textContent = entry.day;
        card.appendChild(heading);
        entry.items.forEach((line) => {
          const p = document.createElement("p");
          p.textContent = line;
          card.appendChild(p);
        });
        calendarGrid.appendChild(card);
      });
    }
  }

  function renderProgressInsights(totalCompleted, totalPending, totalStudyHours, todayPercent) {
    const insightsEl = document.getElementById("progressInsightsGrid");
    if (!insightsEl) return;

    insightsEl.innerHTML = `
      <div class="insight-box">
        <h3>Weekly Study Hours</h3>
        <strong>${totalStudyHours.toFixed(1)} hrs</strong>
      </div>
      <div class="insight-box">
        <h3>Today&rsquo;s Completion Rate</h3>
        <strong>${todayPercent}%</strong>
      </div>
      <div class="insight-box">
        <h3>Tasks Completed</h3>
        <strong>${totalCompleted}</strong>
      </div>
      <div class="insight-box">
        <h3>Remaining Tasks</h3>
        <strong>${totalPending}</strong>
      </div>
    `;
  }

  function renderAllDashboardViews() {
    renderStatsAndProgress();
    renderTodaySchedule();
    renderDeadlines();
    renderSubjectsAndCalendar();
  }

  // Quick Action Dialogs
  function openAddSubjectDialog() {
    openDashModal(
      "Add Subject",
      "Add a New Course",
      `
        <form class="auth-form" id="modalAddSubjectForm">
          <div class="form-group">
            <label for="newSubjCode" class="form-label">Course Code</label>
            <input type="text" id="newSubjCode" class="form-input" placeholder="e.g., CS405" required />
          </div>
          <div class="form-group">
            <label for="newSubjName" class="form-label">Subject Name</label>
            <input type="text" id="newSubjName" class="form-input" placeholder="e.g., Artificial Intelligence" required />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" id="cancelModalBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">Add Subject</button>
          </div>
        </form>
      `
    );

    document.getElementById("cancelModalBtn")?.addEventListener("click", closeDashModal);
    document.getElementById("modalAddSubjectForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = document.getElementById("newSubjCode").value.trim().toUpperCase();
      const name = document.getElementById("newSubjName").value.trim();
      if (!code || !name) return;

      const submitButton = event.currentTarget.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        const result = await window.ScheduleGeniusAPI.subjects.create({
          code,
          name,
          instructor: "Assigned Instructor",
          difficulty: "Medium",
          hoursPerWeek: 3.0,
          description: "Course added from Student Dashboard quick actions.",
        });
        dashState.subjects = upsertSubjectData(result.subject);
        closeDashModal();
        renderAllDashboardViews();
        showToast(`Added subject "${code} — ${name}" to your semester list.`);
      } catch (error) {
        showToast(`Could not add subject: ${error.message}`);
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  function openAddTaskDialog() {
    openDashModal(
      "Add Task",
      "Schedule a Study Task",
      `
        <form class="auth-form" id="modalAddTaskForm">
          <div class="form-group">
            <label for="newTaskSubject" class="form-label">Subject</label>
            <select id="newTaskSubject" class="form-input"></select>
          </div>
          <div class="form-group">
            <label for="newTaskTopic" class="form-label">Task / Study Topic</label>
            <input type="text" id="newTaskTopic" class="form-input" placeholder="e.g., Practice Chapter 5 Problems" required />
          </div>
          <div class="form-group">
            <label for="newTaskTime" class="form-label">Time Block</label>
            <input type="text" id="newTaskTime" class="form-input" value="06:30 PM - 07:30 PM" required />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" id="cancelTaskModalBtn">Cancel</button>
            <button type="submit" class="btn btn-primary">Add to Today&rsquo;s Schedule</button>
          </div>
        </form>
      `
    );

    const subjectSelect = document.getElementById("newTaskSubject");
    if (subjectSelect) {
      dashState.subjects.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.name;
        opt.textContent = `${s.code} — ${s.name}`;
        subjectSelect.appendChild(opt);
      });
      if (dashState.subjects.length === 0) {
        const opt = document.createElement("option");
        opt.value = "General Study";
        opt.textContent = "General Study";
        subjectSelect.appendChild(opt);
      }
    }

    document.getElementById("cancelTaskModalBtn")?.addEventListener("click", closeDashModal);
    document.getElementById("modalAddTaskForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const subject = document.getElementById("newTaskSubject").value;
      const topic = document.getElementById("newTaskTopic").value.trim();
      const time = document.getElementById("newTaskTime").value.trim();
      if (!topic || !time) return;

      const submitButton = event.currentTarget.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        const task = {
          title: topic,
          description: `Scheduled from Dashboard for ${time}.`,
          subject,
          type: "Study",
          priority: "Medium",
          startDate: getTodayISO(),
          deadline: offsetDateISO(2),
          duration: 1.0,
          status: "Pending",
        };
        const result = await window.ScheduleGeniusAPI.tasks.create(taskApiPayload(task));
        dashState.tasks = upsertTaskData(result.task);
        dashState.todaySessions.push({
          id: `s-${Date.now()}`,
          subject,
          topic,
          time,
          hours: 1.0,
          priority: "Medium",
          completed: false,
        });
        closeDashModal();
        renderAllDashboardViews();
        showToast(`Added "${topic}" to Today's Schedule and Task List.`);
      } catch (error) {
        showToast(`Could not add task: ${error.message}`);
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  function openGenerateAiDialog() {
    openDashModal(
      "AI Optimizer",
      "Generate AI Study Schedule",
      `
        <p class="modal-text">
          ScheduleGeniusAI will prioritize your pending sessions by upcoming assignment deadlines and place uncompleted high-focus tasks first.
        </p>
        <div class="modal-actions">
          <button type="button" class="btn btn-outline" id="cancelAiModalBtn">Cancel</button>
          <button type="button" class="btn btn-primary" id="applyAiOrderBtn">Optimize Today&rsquo;s Order</button>
        </div>
      `
    );

    document.getElementById("cancelAiModalBtn")?.addEventListener("click", closeDashModal);
    document.getElementById("applyAiOrderBtn")?.addEventListener("click", () => {
      const priorityRank = { High: 1, Medium: 2, Low: 3 };
      dashState.todaySessions.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (priorityRank[a.priority] || 9) - (priorityRank[b.priority] || 9);
      });
      closeDashModal();
      renderAllDashboardViews();
      showToast("AI optimized Today's Schedule: pending priority tasks moved to the top.");
    });
  }

  document.getElementById("quickAddSubjectBtn")?.addEventListener("click", openAddSubjectDialog);
  document.getElementById("subjectsViewAddBtn")?.addEventListener("click", openAddSubjectDialog);
  document.getElementById("quickAddTaskBtn")?.addEventListener("click", openAddTaskDialog);
  document.getElementById("tasksViewAddBtn")?.addEventListener("click", openAddTaskDialog);
  document.getElementById("quickGenerateAiBtn")?.addEventListener("click", openGenerateAiDialog);
  document.getElementById("aiViewGenerateBtn")?.addEventListener("click", openGenerateAiDialog);

  renderAllDashboardViews();
}

/* ---------------------------
   Subject Management Page
   --------------------------- */
function initSubjectsPage() {
  const pageRoot = document.getElementById("subjectsPageRoot");
  if (!pageRoot) return;

  initSidebarDrawer();

  const totalEl = document.getElementById("subjOverviewTotal");
  const hoursEl = document.getElementById("subjOverviewHours");
  const difficultyEl = document.getElementById("subjOverviewDifficulty");
  const searchInput = document.getElementById("subjectSearchInput");
  const difficultyFilter = document.getElementById("subjectDifficultyFilter");
  const resultsCountEl = document.getElementById("subjectResultsCount");
  const gridEl = document.getElementById("subjectsManageGrid");
  const emptyEl = document.getElementById("subjectsEmptyState");
  const emptyTitleEl = document.getElementById("emptyStateTitle");
  const emptyDescEl = document.getElementById("emptyStateDesc");
  const emptyResetBtn = document.getElementById("emptyResetBtn");
  const toastEl = document.getElementById("subjectsToast");

  // Add / Edit Modal Elements
  const formModal = document.getElementById("subjectFormModal");
  const modalBadge = document.getElementById("subjectModalBadge");
  const modalTitle = document.getElementById("subjectModalTitle");
  const subjectForm = document.getElementById("subjectForm");
  const editingIdInput = document.getElementById("editingSubjectId");
  const nameInput = document.getElementById("subjNameInput");
  const codeInput = document.getElementById("subjCodeInput");
  const instructorInput = document.getElementById("subjInstructorInput");
  const difficultyInput = document.getElementById("subjDifficultyInput");
  const hoursInput = document.getElementById("subjHoursInput");
  const descInput = document.getElementById("subjDescInput");
  const nameError = document.getElementById("subjNameError");
  const codeError = document.getElementById("subjCodeError");
  const instructorError = document.getElementById("subjInstructorError");
  const difficultyError = document.getElementById("subjDifficultyError");
  const hoursError = document.getElementById("subjHoursError");
  const descError = document.getElementById("subjDescError");
  const saveBtn = document.getElementById("saveSubjectBtn");

  // Delete Confirmation Modal Elements
  const deleteModal = document.getElementById("deleteSubjectModal");
  const deleteMessageEl = document.getElementById("deleteModalMessage");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");

  let subjects = loadSubjects();
  let pendingDeleteId = null;
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  function clearAllFormErrors() {
    clearFieldError(nameInput, nameError);
    clearFieldError(codeInput, codeError);
    clearFieldError(instructorInput, instructorError);
    clearFieldError(difficultyInput, difficultyError);
    clearFieldError(hoursInput, hoursError);
    clearFieldError(descInput, descError);
  }

  function openFormModal(subject = null) {
    if (!formModal) return;
    clearAllFormErrors();

    if (subject) {
      editingIdInput.value = subject.id;
      modalBadge.textContent = "Edit Course";
      modalTitle.textContent = "Edit Subject";
      saveBtn.textContent = "Update Subject";
      nameInput.value = subject.name;
      codeInput.value = subject.code;
      instructorInput.value = subject.instructor || "";
      difficultyInput.value = subject.difficulty || "Medium";
      hoursInput.value = String(subject.hoursPerWeek ?? 3);
      descInput.value = subject.description || "";
    } else {
      editingIdInput.value = "";
      modalBadge.textContent = "New Course";
      modalTitle.textContent = "Add Subject";
      saveBtn.textContent = "Save Subject";
      subjectForm.reset();
      difficultyInput.value = "Medium";
    }

    formModal.hidden = false;
    document.body.style.overflow = "hidden";
    nameInput.focus();
  }

  function closeFormModal() {
    if (!formModal) return;
    formModal.hidden = true;
    document.body.style.overflow = "";
  }

  function openDeleteModal(subject) {
    if (!deleteModal || !subject) return;
    pendingDeleteId = subject.id;
    deleteMessageEl.textContent = `Are you sure you want to delete "${subject.code} — ${subject.name}"? This action cannot be undone.`;
    deleteModal.hidden = false;
    document.body.style.overflow = "hidden";
    confirmDeleteBtn?.focus();
  }

  function closeDeleteModal() {
    if (!deleteModal) return;
    pendingDeleteId = null;
    deleteModal.hidden = true;
    document.body.style.overflow = "";
  }

  function renderOverview() {
    const totalCount = subjects.length;
    const totalHours = subjects.reduce((sum, s) => sum + Number(s.hoursPerWeek || 0), 0);
    const counts = { Easy: 0, Medium: 0, Hard: 0 };

    subjects.forEach((s) => {
      if (Object.prototype.hasOwnProperty.call(counts, s.difficulty)) {
        counts[s.difficulty] += 1;
      }
    });

    if (totalEl) totalEl.textContent = String(totalCount);
    if (hoursEl) hoursEl.textContent = `${totalHours.toFixed(1)} hrs`;
    if (difficultyEl) {
      difficultyEl.innerHTML = `
        <span class="diff-pill diff-easy">${counts.Easy} Easy</span>
        <span class="diff-pill diff-medium">${counts.Medium} Medium</span>
        <span class="diff-pill diff-hard">${counts.Hard} Hard</span>
      `;
    }
  }

  function getFilteredSubjects() {
    const query = (searchInput?.value || "").trim().toLowerCase();
    const diff = difficultyFilter?.value || "all";

    return subjects.filter((subj) => {
      const matchesName = subj.name.toLowerCase().includes(query);
      const matchesDiff = diff === "all" || subj.difficulty === diff;
      return matchesName && matchesDiff;
    });
  }

  function renderSubjects() {
    renderOverview();
    const filtered = getFilteredSubjects();
    const hasActiveFilter =
      Boolean((searchInput?.value || "").trim()) ||
      (difficultyFilter?.value || "all") !== "all";

    if (resultsCountEl) {
      resultsCountEl.textContent = `Showing ${filtered.length} of ${subjects.length} subject${
        subjects.length === 1 ? "" : "s"
      }`;
    }

    if (!gridEl || !emptyEl) return;
    gridEl.innerHTML = "";

    if (filtered.length === 0) {
      emptyEl.hidden = false;
      if (subjects.length === 0) {
        emptyTitleEl.textContent = "No subjects added yet";
        emptyDescEl.textContent =
          "Add your first subject to start tracking instructors, difficulty levels, and weekly study-hour targets.";
        if (emptyResetBtn) emptyResetBtn.hidden = true;
      } else if (hasActiveFilter) {
        emptyTitleEl.textContent = "No matching subjects found";
        emptyDescEl.textContent =
          "Try adjusting your search keyword or difficulty filter, or add a new subject.";
        if (emptyResetBtn) emptyResetBtn.hidden = false;
      }
      return;
    }

    emptyEl.hidden = true;

    filtered.forEach((subj) => {
      const card = document.createElement("article");
      card.className = "subject-manage-card";

      const diffClass =
        subj.difficulty === "Easy"
          ? "diff-easy"
          : subj.difficulty === "Hard"
          ? "diff-hard"
          : "diff-medium";

      card.innerHTML = `
        <div>
          <div class="subject-card-badges">
            <span class="subject-code"></span>
            <span class="diff-pill ${diffClass}"></span>
          </div>
          <h2 class="subject-manage-name"></h2>
          <p class="subject-instructor">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <span class="instructor-text"></span>
          </p>
          <p class="subject-desc"></p>
        </div>
        <div class="subject-card-footer">
          <span class="subject-target-hours"></span>
          <div class="subject-card-actions">
            <button type="button" class="btn btn-outline btn-sm edit-subj-btn">Edit</button>
            <button type="button" class="btn btn-outline-danger btn-sm delete-subj-btn">Delete</button>
          </div>
        </div>
      `;

      card.querySelector(".subject-code").textContent = subj.code;
      card.querySelector(".diff-pill").textContent = subj.difficulty;
      card.querySelector(".subject-manage-name").textContent = subj.name;
      card.querySelector(".instructor-text").textContent = subj.instructor || "TBA";
      card.querySelector(".subject-desc").textContent = subj.description || "No description provided.";
      card.querySelector(".subject-target-hours").textContent = `${Number(
        subj.hoursPerWeek
      ).toFixed(1)} hrs / week`;

      card.querySelector(".edit-subj-btn").addEventListener("click", () => {
        openFormModal(subj);
      });

      card.querySelector(".delete-subj-btn").addEventListener("click", () => {
        openDeleteModal(subj);
      });

      gridEl.appendChild(card);
    });
  }

  function validateSubjectForm() {
    clearAllFormErrors();
    let isValid = true;

    const name = nameInput.value.trim();
    const code = codeInput.value.trim();
    const instructor = instructorInput.value.trim();
    const difficulty = difficultyInput.value;
    const hours = Number(hoursInput.value);
    const description = descInput.value.trim();

    if (!name) {
      setFieldError(nameInput, nameError, "Subject name is required.");
      isValid = false;
    }
    if (!code) {
      setFieldError(codeInput, codeError, "Subject code is required.");
      isValid = false;
    }
    if (!instructor) {
      setFieldError(instructorInput, instructorError, "Instructor name is required.");
      isValid = false;
    }
    if (!["Easy", "Medium", "Hard"].includes(difficulty)) {
      setFieldError(difficultyInput, difficultyError, "Please select a valid difficulty.");
      isValid = false;
    }
    if (!hoursInput.value || Number.isNaN(hours) || hours < 0.5 || hours > 40) {
      setFieldError(
        hoursInput,
        hoursError,
        "Enter a weekly target between 0.5 and 40 hours."
      );
      isValid = false;
    }
    if (!description) {
      setFieldError(descInput, descError, "Description is required.");
      isValid = false;
    }

    return isValid
      ? {
          name,
          code: code.toUpperCase(),
          instructor,
          difficulty,
          hoursPerWeek: Math.round(hours * 10) / 10,
          description,
        }
      : null;
  }

  subjectForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = validateSubjectForm();
    if (!data) return;

    const editId = editingIdInput.value;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = editId ? "Updating..." : "Saving...";
    try {
      const result = editId
        ? await window.ScheduleGeniusAPI.subjects.update(editId, data)
        : await window.ScheduleGeniusAPI.subjects.create(data);
      subjects = upsertSubjectData(result.subject);
      closeFormModal();
      renderSubjects();
      showToast(
        editId
          ? `Updated "${data.code} — ${data.name}".`
          : `Added "${data.code} — ${data.name}".`
      );
    } catch (error) {
      showToast(`Could not save subject: ${error.message}`);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = originalLabel;
    }
  });

  // Search & Filter Listeners
  searchInput?.addEventListener("input", renderSubjects);
  difficultyFilter?.addEventListener("change", renderSubjects);
  emptyResetBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    if (difficultyFilter) difficultyFilter.value = "all";
    renderSubjects();
  });

  // Modal Open/Close Listeners
  document.getElementById("openAddSubjectModalBtn")?.addEventListener("click", () => {
    openFormModal(null);
  });
  document.getElementById("emptyAddSubjectBtn")?.addEventListener("click", () => {
    openFormModal(null);
  });
  document.getElementById("closeSubjectFormModal")?.addEventListener("click", closeFormModal);
  document.getElementById("cancelSubjectFormBtn")?.addEventListener("click", closeFormModal);
  formModal?.addEventListener("click", (event) => {
    if (event.target === formModal) closeFormModal();
  });

  document.getElementById("closeDeleteModal")?.addEventListener("click", closeDeleteModal);
  document.getElementById("cancelDeleteBtn")?.addEventListener("click", closeDeleteModal);
  deleteModal?.addEventListener("click", (event) => {
    if (event.target === deleteModal) closeDeleteModal();
  });

  confirmDeleteBtn?.addEventListener("click", async () => {
    if (!pendingDeleteId) return;
    const target = subjects.find((s) => s.id === pendingDeleteId);
    confirmDeleteBtn.disabled = true;
    try {
      await window.ScheduleGeniusAPI.subjects.delete(pendingDeleteId);
      subjects = setSubjectsData(
        subjects.filter((subject) => subject.id !== pendingDeleteId)
      );
      closeDeleteModal();
      renderSubjects();
      if (target) {
        showToast(`Deleted "${target.code} — ${target.name}".`);
      }
    } catch (error) {
      showToast(`Could not delete subject: ${error.message}`);
    } finally {
      confirmDeleteBtn.disabled = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (formModal && !formModal.hidden) closeFormModal();
      if (deleteModal && !deleteModal.hidden) closeDeleteModal();
    }
  });

  renderSubjects();
}

/* ---------------------------
   Task Management Page
   --------------------------- */
function initTasksPage() {
  const pageRoot = document.getElementById("tasksPageRoot");
  if (!pageRoot) return;

  initSidebarDrawer();

  const totalEl = document.getElementById("taskOverviewTotal");
  const pendingEl = document.getElementById("taskOverviewPending");
  const inProgressEl = document.getElementById("taskOverviewInProgress");
  const completedEl = document.getElementById("taskOverviewCompleted");
  const overdueEl = document.getElementById("taskOverviewOverdue");

  const searchInput = document.getElementById("taskSearchInput");
  const subjectFilter = document.getElementById("taskSubjectFilter");
  const priorityFilter = document.getElementById("taskPriorityFilter");
  const statusFilter = document.getElementById("taskStatusFilter");
  const resultsCountEl = document.getElementById("taskResultsCount");
  const gridEl = document.getElementById("tasksManageGrid");
  const emptyEl = document.getElementById("tasksEmptyState");
  const emptyTitleEl = document.getElementById("tasksEmptyTitle");
  const emptyDescEl = document.getElementById("tasksEmptyDesc");
  const emptyResetBtn = document.getElementById("emptyResetTasksBtn");
  const toastEl = document.getElementById("tasksToast");

  // Modal Elements
  const formModal = document.getElementById("taskFormModal");
  const modalBadge = document.getElementById("taskModalBadge");
  const modalTitle = document.getElementById("taskModalTitle");
  const taskForm = document.getElementById("taskForm");
  const editingIdInput = document.getElementById("editingTaskId");
  const titleInput = document.getElementById("taskTitleInput");
  const descInput = document.getElementById("taskDescInput");
  const subjectInput = document.getElementById("taskSubjectInput");
  const typeInput = document.getElementById("taskTypeInput");
  const priorityInput = document.getElementById("taskPriorityInput");
  const statusInput = document.getElementById("taskStatusInput");
  const startDateInput = document.getElementById("taskStartDateInput");
  const deadlineInput = document.getElementById("taskDeadlineInput");
  const durationInput = document.getElementById("taskDurationInput");

  const titleError = document.getElementById("taskTitleError");
  const descError = document.getElementById("taskDescError");
  const subjectError = document.getElementById("taskSubjectError");
  const typeError = document.getElementById("taskTypeError");
  const priorityError = document.getElementById("taskPriorityError");
  const statusError = document.getElementById("taskStatusError");
  const startDateError = document.getElementById("taskStartDateError");
  const deadlineError = document.getElementById("taskDeadlineError");
  const durationError = document.getElementById("taskDurationError");
  const saveBtn = document.getElementById("saveTaskBtn");

  // Delete Modal Elements
  const deleteModal = document.getElementById("deleteTaskModal");
  const deleteMessageEl = document.getElementById("deleteTaskModalMessage");
  const confirmDeleteBtn = document.getElementById("confirmDeleteTaskBtn");

  let tasks = loadTasks();
  let subjects = loadSubjects();
  let pendingDeleteId = null;
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  function populateSubjectDropdowns(selectedSubject = "") {
    subjects = loadSubjects();
    const subjectNames = Array.from(
      new Set([
        ...subjects.map((s) => s.name),
        ...tasks.map((t) => t.subject).filter(Boolean),
      ])
    );

    if (subjectFilter) {
      const prevFilter = subjectFilter.value || "all";
      subjectFilter.innerHTML = "";
      const allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = "All Subjects";
      subjectFilter.appendChild(allOpt);

      subjectNames.forEach((name) => {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        subjectFilter.appendChild(opt);
      });

      subjectFilter.value = subjectNames.includes(prevFilter) ? prevFilter : "all";
    }

    if (subjectInput) {
      subjectInput.innerHTML = "";
      if (subjectNames.length === 0) {
        const opt = document.createElement("option");
        opt.value = "General Study";
        opt.textContent = "General Study (No subjects created yet)";
        subjectInput.appendChild(opt);
      } else {
        subjectNames.forEach((name) => {
          const opt = document.createElement("option");
          opt.value = name;
          opt.textContent = name;
          subjectInput.appendChild(opt);
        });
      }
      if (selectedSubject && subjectNames.includes(selectedSubject)) {
        subjectInput.value = selectedSubject;
      }
    }
  }

  function clearAllTaskErrors() {
    clearFieldError(titleInput, titleError);
    clearFieldError(descInput, descError);
    clearFieldError(subjectInput, subjectError);
    clearFieldError(typeInput, typeError);
    clearFieldError(priorityInput, priorityError);
    clearFieldError(statusInput, statusError);
    clearFieldError(startDateInput, startDateError);
    clearFieldError(deadlineInput, deadlineError);
    clearFieldError(durationInput, durationError);
  }

  function openTaskModal(task = null) {
    if (!formModal) return;
    clearAllTaskErrors();
    populateSubjectDropdowns(task ? task.subject : "");

    if (task) {
      editingIdInput.value = task.id;
      modalBadge.textContent = "Edit Task";
      modalTitle.textContent = "Edit Task";
      saveBtn.textContent = "Update Task";
      titleInput.value = task.title;
      descInput.value = task.description || "";
      subjectInput.value = task.subject;
      typeInput.value = task.type || "Assignment";
      priorityInput.value = task.priority || "Medium";
      statusInput.value = task.status || "Pending";
      startDateInput.value = task.startDate || "";
      deadlineInput.value = task.deadline || getTodayISO();
      durationInput.value = String(task.duration ?? 1.5);
    } else {
      editingIdInput.value = "";
      modalBadge.textContent = "New Task";
      modalTitle.textContent = "Add Task";
      saveBtn.textContent = "Save Task";
      taskForm.reset();
      typeInput.value = "Assignment";
      priorityInput.value = "Medium";
      statusInput.value = "Pending";
      deadlineInput.value = offsetDateISO(3);
      durationInput.value = "2";
      populateSubjectDropdowns("");
    }

    formModal.hidden = false;
    document.body.style.overflow = "hidden";
    titleInput.focus();
  }

  function closeTaskModal() {
    if (!formModal) return;
    formModal.hidden = true;
    document.body.style.overflow = "";
  }

  function openDeleteModal(task) {
    if (!deleteModal || !task) return;
    pendingDeleteId = task.id;
    deleteMessageEl.textContent = `Are you sure you want to delete "${task.title}"? This action cannot be undone.`;
    deleteModal.hidden = false;
    document.body.style.overflow = "hidden";
    confirmDeleteBtn?.focus();
  }

  function closeDeleteModal() {
    if (!deleteModal) return;
    pendingDeleteId = null;
    deleteModal.hidden = true;
    document.body.style.overflow = "";
  }

  function renderOverview() {
    const total = tasks.length;
    const pending = tasks.filter((t) => t.status === "Pending").length;
    const inProgress = tasks.filter((t) => t.status === "In Progress").length;
    const completed = tasks.filter((t) => t.status === "Completed").length;
    const overdue = tasks.filter((t) => isTaskOverdue(t)).length;

    if (totalEl) totalEl.textContent = String(total);
    if (pendingEl) pendingEl.textContent = String(pending);
    if (inProgressEl) inProgressEl.textContent = String(inProgress);
    if (completedEl) completedEl.textContent = String(completed);
    if (overdueEl) overdueEl.textContent = String(overdue);
  }

  function getFilteredTasks() {
    const query = (searchInput?.value || "").trim().toLowerCase();
    const subj = subjectFilter?.value || "all";
    const prio = priorityFilter?.value || "all";
    const stat = statusFilter?.value || "all";

    return tasks
      .filter((task) => {
        const matchesTitle = task.title.toLowerCase().includes(query);
        const matchesSubj = subj === "all" || task.subject === subj;
        const matchesPrio = prio === "all" || task.priority === prio;
        const matchesStat =
          stat === "all"
            ? true
            : stat === "Overdue"
            ? isTaskOverdue(task)
            : task.status === stat;

        return matchesTitle && matchesSubj && matchesPrio && matchesStat;
      })
      .sort((a, b) => {
        const aDone = a.status === "Completed" ? 1 : 0;
        const bDone = b.status === "Completed" ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (a.deadline || "").localeCompare(b.deadline || "");
      });
  }

  function renderTasks() {
    renderOverview();
    populateSubjectDropdowns();
    const filtered = getFilteredTasks();
    const hasFilter =
      Boolean((searchInput?.value || "").trim()) ||
      (subjectFilter?.value || "all") !== "all" ||
      (priorityFilter?.value || "all") !== "all" ||
      (statusFilter?.value || "all") !== "all";

    if (resultsCountEl) {
      resultsCountEl.textContent = `Showing ${filtered.length} of ${tasks.length} task${
        tasks.length === 1 ? "" : "s"
      }`;
    }

    if (!gridEl || !emptyEl) return;
    gridEl.innerHTML = "";

    if (filtered.length === 0) {
      emptyEl.hidden = false;
      if (tasks.length === 0) {
        emptyTitleEl.textContent = "No tasks created yet";
        emptyDescEl.textContent =
          "Add your first assignment, exam, study block, or project to start tracking deadlines.";
        if (emptyResetBtn) emptyResetBtn.hidden = true;
      } else if (hasFilter) {
        emptyTitleEl.textContent = "No matching tasks found";
        emptyDescEl.textContent =
          "Try clearing your search or adjusting the subject, priority, or status filters.";
        if (emptyResetBtn) emptyResetBtn.hidden = false;
      }
      return;
    }

    emptyEl.hidden = true;

    filtered.forEach((task) => {
      const overdue = isTaskOverdue(task);
      const isCompleted = task.status === "Completed";

      const card = document.createElement("article");
      card.className = `task-manage-card${overdue ? " is-overdue" : ""}${
        isCompleted ? " is-completed" : ""
      }`;

      const priorityClass =
        task.priority === "High"
          ? "priority-high"
          : task.priority === "Medium"
          ? "priority-medium"
          : "priority-low";

      const statusClass =
        task.status === "Completed"
          ? "status-completed"
          : task.status === "In Progress"
          ? "status-in-progress"
          : "status-pending";

      card.innerHTML = `
        <div>
          <div class="task-card-top">
            <div class="task-card-badges">
              <span class="task-type-badge"></span>
              <span class="priority-pill ${priorityClass}"></span>
              <span class="status-pill ${statusClass}"></span>
              ${overdue ? '<span class="overdue-badge">Overdue</span>' : ""}
            </div>
          </div>
          <h2 class="task-card-title"></h2>
          <span class="task-card-subject"></span>
          <p class="task-card-desc"></p>
        </div>

        <div class="task-meta-grid">
          <span class="task-meta-item">Deadline: <strong class="meta-deadline"></strong></span>
          <span class="task-meta-item">Duration: <strong class="meta-duration"></strong></span>
          ${
            task.startDate
              ? '<span class="task-meta-item">Start: <strong class="meta-start"></strong></span>'
              : ""
          }
        </div>

        <div class="task-card-footer">
          <button type="button" class="btn btn-sm btn-complete-toggle${
            isCompleted ? " completed" : ""
          }"></button>
          <div class="subject-card-actions">
            <button type="button" class="btn btn-outline btn-sm edit-task-btn">Edit</button>
            <button type="button" class="btn btn-outline-danger btn-sm delete-task-btn">Delete</button>
          </div>
        </div>
      `;

      card.querySelector(".task-type-badge").textContent = task.type;
      card.querySelector(".priority-pill").textContent = `${task.priority} Priority`;
      card.querySelector(".status-pill").textContent = task.status;
      card.querySelector(".task-card-title").textContent = task.title;
      card.querySelector(".task-card-subject").textContent = task.subject;
      card.querySelector(".task-card-desc").textContent = task.description;
      card.querySelector(".meta-deadline").textContent = formatDisplayDate(task.deadline);
      card.querySelector(".meta-duration").textContent = `${Number(task.duration).toFixed(1)} hrs`;
      if (task.startDate) {
        const startEl = card.querySelector(".meta-start");
        if (startEl) startEl.textContent = formatDisplayDate(task.startDate);
      }

      const completeBtn = card.querySelector(".btn-complete-toggle");
      completeBtn.textContent = isCompleted ? "✓ Completed (Reopen)" : "Mark Completed";
      completeBtn.addEventListener("click", async () => {
        completeBtn.disabled = true;
        const updatedTask = { ...task, status: isCompleted ? "Pending" : "Completed" };
        try {
          const result = await window.ScheduleGeniusAPI.tasks.update(
            task.id,
            taskApiPayload(updatedTask)
          );
          tasks = upsertTaskData(result.task);
          renderTasks();
          showToast(
            result.task.status === "Completed"
              ? `Marked "${task.title}" as completed.`
              : `Reopened "${task.title}" as pending.`
          );
        } catch (error) {
          showToast(`Could not update task: ${error.message}`);
          completeBtn.disabled = false;
        }
      });

      card.querySelector(".edit-task-btn").addEventListener("click", () => {
        openTaskModal(task);
      });

      card.querySelector(".delete-task-btn").addEventListener("click", () => {
        openDeleteModal(task);
      });

      gridEl.appendChild(card);
    });
  }

  function validateTaskForm() {
    clearAllTaskErrors();
    let isValid = true;

    const title = titleInput.value.trim();
    const description = descInput.value.trim();
    const subject = subjectInput.value;
    const type = typeInput.value;
    const priority = priorityInput.value;
    const status = statusInput.value;
    const startDate = startDateInput.value;
    const deadline = deadlineInput.value;
    const duration = Number(durationInput.value);

    if (!title) {
      setFieldError(titleInput, titleError, "Task title is required.");
      isValid = false;
    }
    if (!description) {
      setFieldError(descInput, descError, "Description is required.");
      isValid = false;
    }
    if (!subject) {
      setFieldError(subjectInput, subjectError, "Please select a subject.");
      isValid = false;
    }
    if (!["Assignment", "Exam", "Study", "Project"].includes(type)) {
      setFieldError(typeInput, typeError, "Please select a valid task type.");
      isValid = false;
    }
    if (!["High", "Medium", "Low"].includes(priority)) {
      setFieldError(priorityInput, priorityError, "Please select a valid priority.");
      isValid = false;
    }
    if (!["Pending", "In Progress", "Completed"].includes(status)) {
      setFieldError(statusInput, statusError, "Please select a valid status.");
      isValid = false;
    }
    if (!deadline) {
      setFieldError(deadlineInput, deadlineError, "Deadline date is required.");
      isValid = false;
    }
    if (startDate && deadline && startDate > deadline) {
      setFieldError(
        startDateInput,
        startDateError,
        "Start date cannot be after the deadline."
      );
      isValid = false;
    }
    if (!durationInput.value || Number.isNaN(duration) || duration < 0.5 || duration > 100) {
      setFieldError(
        durationInput,
        durationError,
        "Enter an estimated duration between 0.5 and 100 hours."
      );
      isValid = false;
    }

    return isValid
      ? {
          title,
          description,
          subject,
          type,
          priority,
          status,
          startDate: startDate || "",
          deadline,
          duration: Math.round(duration * 10) / 10,
        }
      : null;
  }

  taskForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = validateTaskForm();
    if (!data) return;

    const editId = editingIdInput.value;
    const originalLabel = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = editId ? "Updating..." : "Saving...";
    try {
      const requestData = taskApiPayload(data);
      const result = editId
        ? await window.ScheduleGeniusAPI.tasks.update(editId, requestData)
        : await window.ScheduleGeniusAPI.tasks.create(requestData);
      tasks = upsertTaskData(result.task);
      closeTaskModal();
      renderTasks();
      showToast(
        editId
          ? `Updated task "${data.title}".`
          : `Added task "${data.title}".`
      );
    } catch (error) {
      showToast(`Could not save task: ${error.message}`);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = originalLabel;
    }
  });

  // Filter & Search Listeners
  searchInput?.addEventListener("input", renderTasks);
  subjectFilter?.addEventListener("change", renderTasks);
  priorityFilter?.addEventListener("change", renderTasks);
  statusFilter?.addEventListener("change", renderTasks);

  emptyResetBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    if (subjectFilter) subjectFilter.value = "all";
    if (priorityFilter) priorityFilter.value = "all";
    if (statusFilter) statusFilter.value = "all";
    renderTasks();
  });

  // Modal Open / Close Listeners
  document.getElementById("openAddTaskModalBtn")?.addEventListener("click", () => {
    openTaskModal(null);
  });
  document.getElementById("emptyAddTaskBtn")?.addEventListener("click", () => {
    openTaskModal(null);
  });
  document.getElementById("closeTaskFormModal")?.addEventListener("click", closeTaskModal);
  document.getElementById("cancelTaskFormBtn")?.addEventListener("click", closeTaskModal);
  formModal?.addEventListener("click", (event) => {
    if (event.target === formModal) closeTaskModal();
  });

  document.getElementById("closeDeleteTaskModal")?.addEventListener("click", closeDeleteModal);
  document.getElementById("cancelDeleteTaskBtn")?.addEventListener("click", closeDeleteModal);
  deleteModal?.addEventListener("click", (event) => {
    if (event.target === deleteModal) closeDeleteModal();
  });

  confirmDeleteBtn?.addEventListener("click", async () => {
    if (!pendingDeleteId) return;
    const target = tasks.find((t) => t.id === pendingDeleteId);
    confirmDeleteBtn.disabled = true;
    try {
      await window.ScheduleGeniusAPI.tasks.delete(pendingDeleteId);
      tasks = setTasksData(tasks.filter((task) => task.id !== pendingDeleteId));
      closeDeleteModal();
      renderTasks();
      if (target) {
        showToast(`Deleted task "${target.title}".`);
      }
    } catch (error) {
      showToast(`Could not delete task: ${error.message}`);
    } finally {
      confirmDeleteBtn.disabled = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (formModal && !formModal.hidden) closeTaskModal();
      if (deleteModal && !deleteModal.hidden) closeDeleteModal();
    }
  });

  renderTasks();
}

/* =========================================
   AI SCHEDULE GENERATOR
   Part 1: Initialization and Availability
   ========================================= */

   
function initAiSchedulePage() {
  const main = document.getElementById("aiScheduleMain");

  // Do nothing on pages other than AI Schedule
  if (!main) return;
  if (main.dataset.scheduleHandlersInitialized === "true") return;
  main.dataset.scheduleHandlersInitialized = "true";

  const startInput = document.getElementById("aiStartTime");
  const endInput = document.getElementById("aiEndTime");
  const dayInputs = document.querySelectorAll('input[name="availDay"]');
  const availForm = document.getElementById("aiAvailForm");
  const availToggle = document.getElementById("aiAvailToggle");
  const availBody = document.getElementById("aiAvailBody");
  const dateElement = document.getElementById("aiSchedDate");
  const emptyState = document.getElementById("aiEmptyState");
  const scheduleContent = document.getElementById("aiScheduleContent");
  const toast = document.getElementById("aiSchedToast");
  const generateButton = document.getElementById("aiGenerateBtn");
  const regenerateButton = document.getElementById("aiRegenerateBtn");
  const summarySection = document.getElementById("aiSummarySection");
  const timetableSection = document.getElementById("aiTimetableSection");
  const timetableGrid = document.getElementById("aiTimetableGrid");
  const warningsContainer = document.getElementById("aiWarnings");
  const dailySummary = document.getElementById("aiDailySummary");

  const tasks = loadTasks();

  // Display today's date
  if (dateElement) {
    dateElement.textContent = new Date().toLocaleDateString(
      "en-IN",
      { day: "numeric", month: "short", year: "numeric" }
    );
  }

  // Show empty state if there are no subjects or tasks
  const activeTasks = tasks.filter(
    task => task.status !== "Completed"
  );

  if (activeTasks.length === 0) {
    emptyState.hidden = false;
    scheduleContent.hidden = true;
  } else {
    emptyState.hidden = true;
    scheduleContent.hidden = false;
  }

  // Show notification messages
  function showAiToast(message) {
    if (!toast) return;

    toast.textContent = message;
    toast.hidden = false;

    window.setTimeout(() => {
      toast.hidden = true;
    }, 3000);
  }

  // Collapse and expand availability settings
  availToggle?.addEventListener("click", () => {
    const isExpanded = availToggle.getAttribute("aria-expanded") === "true";

    availToggle.setAttribute("aria-expanded", String(!isExpanded));
    availBody.hidden = isExpanded;
  });

  // Validate availability settings
  function getAvailability() {
    const selectedDays = Array.from(dayInputs)
      .filter(input => input.checked)
      .map(input => input.value);

    const startTime = startInput.value;
    const endTime = endInput.value;

    if (selectedDays.length === 0) {
      showAiToast("Please select at least one available day.");
      return null;
    }

    if (!startTime || !endTime || startTime >= endTime) {
      showAiToast("End time must be later than start time.");
      return null;
    }

    return {
      days: selectedDays,
      startTime,
      endTime,
      sessionDuration: Number(
        document.getElementById("aiSessionDuration").value
      ),
      breakDuration: Number(
        document.getElementById("aiBreakDuration").value
      ),
      maxDailyHours: Number(
        document.getElementById("aiMaxHours").value
      )
    };
  }

  // Check availability whenever the form changes
  availForm?.addEventListener("change", () => {
    getAvailability();
  });

  // Keep the function available for the next implementation section
  window.getAiAvailability = getAvailability;

  function appendSummaryPill(label, value) {
    if (!dailySummary) return;

    const pill = document.createElement("div");
    pill.className = "ai-daily-pill";
    const labelElement = document.createElement("span");
    labelElement.className = "day-name";
    labelElement.textContent = label;
    const valueElement = document.createElement("span");
    valueElement.className = "day-hours";
    valueElement.textContent = String(value);
    pill.append(labelElement, valueElement);
    dailySummary.appendChild(pill);
  }

  function renderScheduleSummary(report) {
    const summary = report.summary;
    const hoursElement = document.getElementById("aiStatHours");
    const sessionsElement = document.getElementById("aiStatSessions");
    const scheduledElement = document.getElementById("aiStatScheduled");
    const unscheduledElement = document.getElementById("aiStatUnscheduled");
    const hours = Number(summary.totalScheduledStudyHours);

    if (hoursElement) hoursElement.textContent = Number.isFinite(hours) ? hours.toFixed(1) : "0";
    if (sessionsElement) {
      sessionsElement.textContent = String(summary.totalStudySessionCount || 0);
    }
    if (scheduledElement) {
      scheduledElement.textContent = String(summary.totalScheduledTaskCount || 0);
    }
    if (unscheduledElement) {
      unscheduledElement.textContent = String(summary.unscheduledTaskCount || 0);
    }

    if (dailySummary) {
      dailySummary.replaceChildren();
      appendSummaryPill("Fully scheduled", summary.fullyScheduledTaskCount || 0);
      appendSummaryPill("Partially scheduled", summary.partiallyScheduledTaskCount || 0);
      appendSummaryPill("Completely unscheduled", summary.completelyUnscheduledTaskCount || 0);

      report.schedule.days.forEach((day) => {
        const studyMinutes = day.slots.reduce(
          (total, slot) =>
            total +
            (slot.type === "Study" &&
            (slot.taskId !== undefined ||
              slot.taskTitle !== undefined ||
              slot.taskSubject !== undefined)
              ? Number(slot.durationMinutes) || 0
              : 0),
          0
        );
        if (studyMinutes > 0) {
          appendSummaryPill(day.dayName || day.date, `${(studyMinutes / 60).toFixed(1)} h`);
        }
      });
    }

    if (summarySection) summarySection.hidden = false;
  }

  function renderTimetable(report) {
    if (!timetableGrid || !timetableSection) return;
    timetableGrid.replaceChildren();

    const days = Array.isArray(report.schedule.days) ? report.schedule.days : [];
    if (days.length === 0) {
      const emptyMessage = document.createElement("div");
      emptyMessage.className = "ai-tt-no-sessions";
      emptyMessage.textContent = "No available study days. Check your availability settings.";
      timetableGrid.appendChild(emptyMessage);
      timetableSection.hidden = false;
      return;
    }

    const allTasks = [
      ...report.schedule.scheduledTasks,
      ...report.schedule.unscheduledTasks,
    ];
    const taskById = new Map();
    const subjectColors = new Map();
    allTasks.forEach((task) => {
      if (task.id !== undefined) taskById.set(task.id, task);
      if (task.subject && !subjectColors.has(task.subject)) {
        subjectColors.set(task.subject, subjectColors.size % 8);
      }
    });

    days.forEach((day) => {
      const dayCard = document.createElement("div");
      dayCard.className = "ai-tt-day";
      const header = document.createElement("div");
      header.className = "ai-tt-day-header";
      header.textContent = day.dayName || "Study day";
      const dateLabel = document.createElement("span");
      dateLabel.className = "ai-tt-date";
      dateLabel.textContent = day.date || "";
      header.appendChild(dateLabel);
      dayCard.appendChild(header);

      const sessionList = document.createElement("div");
      sessionList.className = "ai-tt-sessions";
      const assignedSlots = (Array.isArray(day.slots) ? day.slots : []).filter(
        (slot) =>
          slot.type === "Study" &&
          (slot.taskId !== undefined ||
            slot.taskTitle !== undefined ||
            slot.taskSubject !== undefined)
      );

      if (assignedSlots.length === 0) {
        const noSessions = document.createElement("div");
        noSessions.className = "ai-tt-no-sessions";
        noSessions.textContent = "No sessions scheduled";
        sessionList.appendChild(noSessions);
      } else {
        day.slots.forEach((slot) => {
          if (slot.type === "Break") {
            const breakElement = document.createElement("div");
            breakElement.className = "ai-tt-break";
            breakElement.textContent = `Break - ${slot.durationMinutes} min`;
            sessionList.appendChild(breakElement);
            return;
          }
          if (
            slot.type !== "Study" ||
            (slot.taskId === undefined &&
              slot.taskTitle === undefined &&
              slot.taskSubject === undefined)
          ) {
            return;
          }

          const task = slot.taskId !== undefined ? taskById.get(slot.taskId) : null;
          const subject = slot.taskSubject || (task && task.subject) || "";
          const subjectColor = subjectColors.has(subject) ? subjectColors.get(subject) : 0;
          const session = document.createElement("div");
          session.className = `ai-tt-session ai-subj-${subjectColor}`;

          const title = document.createElement("div");
          title.className = "ai-tt-session-title";
          title.textContent = slot.taskTitle || (task && task.title) || "Study session";
          const subjectElement = document.createElement("div");
          subjectElement.className = "ai-tt-session-subject";
          subjectElement.textContent = subject;
          const time = document.createElement("div");
          time.className = "ai-tt-session-time";
          time.textContent = `${slot.startTime} - ${slot.endTime}`;
          session.append(title, subjectElement, time);

          if (task && task.priority) {
            const priority = document.createElement("span");
            priority.className = "ai-tt-session-priority";
            priority.textContent = task.priority;
            session.appendChild(priority);
          }
          sessionList.appendChild(session);
        });
      }

      dayCard.appendChild(sessionList);
      timetableGrid.appendChild(dayCard);
    });

    timetableSection.hidden = false;
  }

  function renderWarnings(report) {
    if (!warningsContainer) return;
    warningsContainer.replaceChildren();
    const messages = [];
    const errors = Array.isArray(report.validationResults.errors)
      ? report.validationResults.errors
      : [];
    errors.forEach((error) => {
      if (error && error.message) messages.push(error.message);
    });

    if (report.summary.unscheduledTaskCount > 0) {
      messages.push(
        `${report.summary.unscheduledTaskCount} task(s) have remaining study time unscheduled.`
      );
    }
    if (!Array.isArray(report.schedule.days) || report.schedule.days.length === 0) {
      messages.push("No available study days were found. Review your availability settings.");
    }

    messages.forEach((message) => {
      const banner = document.createElement("div");
      banner.className = "ai-warning-banner";
      const text = document.createElement("p");
      text.className = "ai-warning-text";
      text.textContent = message;
      banner.appendChild(text);
      warningsContainer.appendChild(banner);
    });
    warningsContainer.hidden = messages.length === 0;
  }

  function generateAndRenderSchedule() {
    const report = buildStudyScheduleReport();
    renderScheduleSummary(report);
    renderTimetable(report);
    renderWarnings(report);

    if (regenerateButton) regenerateButton.disabled = false;
    if (report.schedule.days.length > 0) {
      showAiToast(
        report.summary.totalStudySessionCount > 0
          ? "Study schedule generated."
          : "No study sessions could be scheduled with the current settings."
      );
    }
  }

  generateButton?.addEventListener("click", generateAndRenderSchedule);
  regenerateButton?.addEventListener("click", generateAndRenderSchedule);

  console.log("AI Schedule page initialized.");
}
