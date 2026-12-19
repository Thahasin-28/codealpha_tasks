// Grab display and button elements from the page
const displayEl = document.querySelector(".display");
const expressionEl = document.getElementById("expression");
const resultEl = document.getElementById("result");
const keypadEl = document.querySelector(".keypad");
const operatorButtons = document.querySelectorAll('[data-action="operator"]');

// Calculator state
const state = {
  currentInput: "0",
  previousValue: null,
  operator: null,
  shouldResetInput: false,
  justEvaluated: false,
  hasError: false,
  expressionText: "",
};

const MAX_INPUT_LENGTH = 14;

const OPERATOR_SYMBOLS = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
};

// Perform arithmetic and guard against division by zero or invalid results
function calculate(first, second, operator) {
  let value;

  switch (operator) {
    case "+":
      value = first + second;
      break;
    case "-":
      value = first - second;
      break;
    case "*":
      value = first * second;
      break;
    case "/":
      if (second === 0) {
        return { error: "Cannot divide by 0" };
      }
      value = first / second;
      break;
    default:
      return { value: second };
  }

  if (!Number.isFinite(value)) {
    return { error: "Number is too large" };
  }

  // Round to 12 significant digits to avoid floating-point artifacts like 0.1 + 0.2
  const cleanValue = Number(value.toPrecision(12));
  return { value: cleanValue };
}

// Convert a number into a clean string that fits neatly on the display
function formatNumber(num) {
  if (Object.is(num, -0) || num === 0) {
    return "0";
  }

  const abs = Math.abs(num);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-8)) {
    return num.toExponential(6).replace(/\.?0+e/, "e");
  }

  return String(num);
}

// Reset the calculator back to its starting state
function clearAll() {
  state.currentInput = "0";
  state.previousValue = null;
  state.operator = null;
  state.shouldResetInput = false;
  state.justEvaluated = false;
  state.hasError = false;
  state.expressionText = "";
  updateDisplay();
}

// Show a friendly error message and stop pending operations
function showError(message) {
  state.currentInput = message;
  state.previousValue = null;
  state.operator = null;
  state.shouldResetInput = true;
  state.justEvaluated = false;
  state.hasError = true;
  state.expressionText = "Press C or type a number to continue";
  updateDisplay();
}

// Handle number buttons (0-9)
function handleDigit(digit) {
  if (state.hasError) {
    clearAll();
  }

  if (state.justEvaluated) {
    state.previousValue = null;
    state.operator = null;
    state.expressionText = "";
    state.justEvaluated = false;
  }

  if (state.shouldResetInput) {
    state.currentInput = digit;
    state.shouldResetInput = false;
  } else if (state.currentInput === "0") {
    state.currentInput = digit;
  } else if (state.currentInput.length < MAX_INPUT_LENGTH) {
    state.currentInput += digit;
  }

  updateDisplay();
}

// Handle decimal point button (.)
function handleDecimal() {
  if (state.hasError) {
    clearAll();
  }

  if (state.justEvaluated) {
    state.previousValue = null;
    state.operator = null;
    state.expressionText = "";
    state.justEvaluated = false;
    state.currentInput = "0.";
    state.shouldResetInput = false;
    updateDisplay();
    return;
  }

  if (state.shouldResetInput) {
    state.currentInput = "0.";
    state.shouldResetInput = false;
    updateDisplay();
    return;
  }

  if (!state.currentInput.includes(".") && state.currentInput.length < MAX_INPUT_LENGTH) {
    state.currentInput += ".";
    updateDisplay();
  }
}

// Handle +, -, *, / operators including chained calculations
function handleOperator(nextOperator) {
  if (state.hasError) {
    return;
  }

  const currentNumber = parseFloat(state.currentInput);

  if (state.operator !== null && !state.shouldResetInput) {
    const outcome = calculate(state.previousValue, currentNumber, state.operator);
    if (outcome.error) {
      showError(outcome.error);
      return;
    }
    state.previousValue = outcome.value;
    state.currentInput = formatNumber(outcome.value);
  } else {
    state.previousValue = currentNumber;
  }

  state.operator = nextOperator;
  state.shouldResetInput = true;
  state.justEvaluated = false;
  state.expressionText = `${formatNumber(state.previousValue)} ${OPERATOR_SYMBOLS[nextOperator]}`;
  updateDisplay();
}

// Handle equals (=)
function handleEquals() {
  if (state.hasError) {
    return;
  }

  const currentNumber = parseFloat(state.currentInput);

  if (state.operator === null || state.previousValue === null) {
    const formatted = formatNumber(currentNumber);
    state.currentInput = formatted;
    state.expressionText = `${formatted} =`;
    state.shouldResetInput = true;
    state.justEvaluated = true;
    updateDisplay();
    return;
  }

  const firstFormatted = formatNumber(state.previousValue);
  const secondFormatted = formatNumber(currentNumber);
  const symbol = OPERATOR_SYMBOLS[state.operator];

  const outcome = calculate(state.previousValue, currentNumber, state.operator);
  if (outcome.error) {
    showError(outcome.error);
    return;
  }

  state.expressionText = `${firstFormatted} ${symbol} ${secondFormatted} =`;
  state.currentInput = formatNumber(outcome.value);
  state.previousValue = null;
  state.operator = null;
  state.shouldResetInput = true;
  state.justEvaluated = true;
  updateDisplay();
}

// Handle delete/backspace
function handleDelete() {
  if (state.hasError) {
    clearAll();
    return;
  }

  // After pressing an operator, wait for the next number instead of erasing the first one
  if (state.shouldResetInput && !state.justEvaluated) {
    return;
  }

  if (state.justEvaluated) {
    state.justEvaluated = false;
    state.shouldResetInput = false;
    state.expressionText = "";
  }

  if (
    state.currentInput.length <= 1 ||
    (state.currentInput.length === 2 && state.currentInput.startsWith("-"))
  ) {
    state.currentInput = "0";
  } else {
    state.currentInput = state.currentInput.slice(0, -1);
  }

  updateDisplay();
}

// Sync the screen text and button highlight states
function updateDisplay() {
  expressionEl.textContent = state.expressionText || "\u00A0";
  resultEl.textContent = state.currentInput;

  displayEl.classList.toggle("is-error", state.hasError);
  displayEl.classList.toggle("is-compact", !state.hasError && state.currentInput.length > 10);

  operatorButtons.forEach((button) => {
    const isActive =
      button.dataset.value === state.operator && state.shouldResetInput && !state.hasError;
    button.classList.toggle("is-active", isActive);
  });
}

// Briefly highlight the matching button when typing on a physical keyboard
function flashButton(keyName) {
  const button = document.querySelector(`.key[data-key="${CSS.escape(keyName)}"]`);
  if (!button) {
    return;
  }

  button.classList.add("is-pressed");
  window.setTimeout(() => {
    button.classList.remove("is-pressed");
  }, 130);
}

// Handle mouse/touch clicks on the keypad
keypadEl.addEventListener("click", (event) => {
  const button = event.target.closest("button.key");
  if (!button) {
    return;
  }

  const { action, value } = button.dataset;

  if (action === "digit") {
    handleDigit(value);
  } else if (action === "decimal") {
    handleDecimal();
  } else if (action === "operator") {
    handleOperator(value);
  } else if (action === "equals") {
    handleEquals();
  } else if (action === "clear") {
    clearAll();
  } else if (action === "delete") {
    handleDelete();
  }
});

// Handle keyboard shortcuts
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  const { key } = event;

  if (/^[0-9]$/.test(key)) {
    handleDigit(key);
    flashButton(key);
    return;
  }

  if (key === ".") {
    handleDecimal();
    flashButton(".");
    return;
  }

  if (key === "+" || key === "-" || key === "*" || key === "/") {
    if (key === "/") {
      event.preventDefault();
    }
    handleOperator(key);
    flashButton(key);
    return;
  }

  if (key === "Enter" || key === "=") {
    event.preventDefault();
    handleEquals();
    flashButton("Enter");
    return;
  }

  if (key === "Backspace") {
    event.preventDefault();
    handleDelete();
    flashButton("Backspace");
    return;
  }

  if (key === "Escape" || key === "Delete" || key.toLowerCase() === "c") {
    event.preventDefault();
    clearAll();
    flashButton("Escape");
  }
});

// Initialize the display on first load
updateDisplay();