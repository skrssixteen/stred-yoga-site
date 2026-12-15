const menuToggle = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('#primary-nav');

menuToggle?.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  primaryNav?.classList.toggle('is-open', !isOpen);
});

primaryNav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    menuToggle?.setAttribute('aria-expanded', 'false');
    primaryNav.classList.remove('is-open');
  });
});

const filterButtons = document.querySelectorAll('.filter-button');
const classRows = document.querySelectorAll('.class-row');

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    filterButtons.forEach((item) => {
      const selected = item === button;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    classRows.forEach((row) => {
      row.classList.toggle('is-hidden', filter !== 'all' && row.dataset.style !== filter);
    });
  });
});

const signupForm = document.querySelector('.signup-form');
const emailInput = document.querySelector('#email');
const formStatus = document.querySelector('.form-status');

signupForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!emailInput?.value || !emailInput.checkValidity()) {
    formStatus.textContent = 'Please enter a valid email address.';
    emailInput?.focus();
    return;
  }
  fetch('/api/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: emailInput.value })
  })
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Signup failed');
      formStatus.textContent = data.message;
      signupForm.reset();
    })
    .catch(() => {
      formStatus.textContent = 'We could not save that just now. Please try again.';
    });
});

document.querySelectorAll('.image-frame').forEach((image) => {
  image.addEventListener('error', () => {
    image.style.backgroundImage = 'linear-gradient(135deg, #d3dfd3, #e9cbb9)';
  });
});

const assistantLauncher = document.querySelector('.assistant-launcher');
const assistantPanel = document.querySelector('#assistant-panel');
const assistantClose = document.querySelector('.assistant-close');
const assistantForm = document.querySelector('.assistant-form');
const assistantInput = document.querySelector('#assistant-input');
const assistantMessages = document.querySelector('.assistant-messages');

const assistantReplies = [
  {
    keywords: ['new', 'start', 'beginner', 'first'],
    reply: 'Welcome in. Try Midday Reset or any Slow + steady class: both are beginner friendly, with room to move at your own pace.'
  },
  {
    keywords: ['stress', 'calm', 'unwind', 'gentle', 'sleep', 'tired'],
    reply: 'For a softer day, choose Unwind + restore. Take longer exhales, keep your effort easy, and let the practice be enough.'
  },
  {
    keywords: ['energy', 'strong', 'strength', 'workout', 'active'],
    reply: 'Good morning flow or Weekend energy would be a lovely place to begin. Both bring warmth and steadiness without asking you to rush.'
  },
  {
    keywords: ['breath', 'breathe', 'meditat', 'focus'],
    reply: 'Start with five slow rounds: inhale for four, exhale for six. If you want more guidance, explore Reset your breath in the practice paths.'
  }
];

const openAssistant = () => {
  assistantPanel.hidden = false;
  assistantLauncher.setAttribute('aria-expanded', 'true');
  assistantInput?.focus();
};

const closeAssistant = () => {
  assistantPanel.hidden = true;
  assistantLauncher.setAttribute('aria-expanded', 'false');
  assistantLauncher.focus();
};

const addAssistantMessage = (text, type) => {
  const message = document.createElement('div');
  message.className = `assistant-message assistant-message-${type}`;
  message.textContent = text;
  assistantMessages.appendChild(message);
  assistantMessages.scrollTop = assistantMessages.scrollHeight;
};

const getAssistantFallback = (question) => {
  const match = assistantReplies.find(({ keywords }) => keywords.some((keyword) => question.includes(keyword)));
  return match?.reply || 'Start with one honest breath and choose the class that feels kindest today. You can browse the schedule below, or tell me a little more about what you need.';
};

const getAssistantReply = async (question) => {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: question })
    });
    if (!response.ok) throw new Error(`Assistant request failed: ${response.status}`);
    const data = await response.json();
    if (!data.reply) throw new Error('Assistant response was empty');
    return data.reply;
  } catch {
    return getAssistantFallback(question);
  }
};

assistantLauncher?.addEventListener('click', () => {
  assistantPanel.hidden ? openAssistant() : closeAssistant();
});
assistantClose?.addEventListener('click', closeAssistant);

document.querySelectorAll('[data-question]').forEach((button) => {
  button.addEventListener('click', () => {
    assistantInput.value = button.dataset.question;
    assistantForm.requestSubmit();
  });
});

assistantForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = assistantInput.value.trim();
  if (!question) return;
  addAssistantMessage(question, 'user');
  assistantInput.value = '';
  window.setTimeout(async () => {
    addAssistantMessage(await getAssistantReply(question), 'bot');
  }, 350);
});
