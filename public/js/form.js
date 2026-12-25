/* ==========================================================================
   AstroVaani – Free Report Form & Contact Form Handling
   ========================================================================== */

const REPORT_REF_KEY = 'astrovaani_report_ref';

// Simple country-code aware phone digit length rules
const PHONE_RULES = {
    '+91': { min: 10, max: 10, label: '10 digits for India (+91)' },
    '+1': { min: 10, max: 10, label: '10 digits for US/CA (+1)' },
    '+44': { min: 10, max: 10, label: '10 digits for UK (+44)' },
    '+61': { min: 9, max: 9, label: '9 digits for Australia (+61)' },
    '+971': { min: 9, max: 9, label: '9 digits for UAE (+971)' },
    '+65': { min: 8, max: 8, label: '8 digits for Singapore (+65)' },
    '+49': { min: 7, max: 13, label: '7–13 digits for Germany (+49)' },
    '+33': { min: 9, max: 9, label: '9 digits for France (+33)' },
    '+81': { min: 9, max: 10, label: '9–10 digits for Japan (+81)' }
};

// Storage availability gate. The site always loads normally, but submissions
// are disabled (with a clear notice) until permanent storage is configured.
let storageEnabled = true;

const REPORT_DISABLED_MESSAGE =
    'Report generation is temporarily unavailable while we finish setting up secure, ' +
    'permanent storage. The site is fully viewable, and this feature will be enabled shortly.';
const CONTACT_DISABLED_MESSAGE =
    'Our contact form is temporarily unavailable while we finish setting up secure, ' +
    'permanent storage. Please try again shortly.';

document.addEventListener('DOMContentLoaded', () => {
    initSavedReportBanner();
    initAstrologyForm();
    initContactForm();
    checkStorageStatus();
});

// Ask the server whether permanent storage is configured and, if not, clearly
// disable the submission forms so visitors are never left with a broken form.
async function checkStorageStatus() {
    try {
        const response = await fetch('/api/health');
        if (!response.ok) return;
        const data = await response.json();
        if (data && data.storage && data.storage.enabled === false) {
            storageEnabled = false;
            disableFormForStorage('submitReportBtn', 'formAlert', REPORT_DISABLED_MESSAGE);
            disableFormForStorage('contactSubmitBtn', 'contactAlert', CONTACT_DISABLED_MESSAGE);
        }
    } catch {
        // If the health check is unreachable, leave the forms untouched.
    }
}

function disableFormForStorage(buttonId, alertId, message) {
    const btn = document.getElementById(buttonId);
    if (btn) {
        btn.disabled = true;
        const label = btn.querySelector('.btn-label');
        if (label) label.textContent = 'Temporarily Unavailable';
    }
    const alertEl = document.getElementById(alertId);
    if (alertEl) {
        alertEl.textContent = message;
        alertEl.className = 'form-alert is-info';
        alertEl.hidden = false;
    }
}

// Show returning user banner ONLY if localStorage holds a reportRef token
// (We intentionally never store email, phone, or birth details in localStorage.)
function initSavedReportBanner() {
    const banner = document.getElementById('savedReportBanner');
    const link = document.getElementById('viewSavedReportLink');
    if (!banner || !link) return;

    try {
        const ref = window.localStorage.getItem(REPORT_REF_KEY);
        if (ref && /^[a-f0-9]{32}$/.test(ref)) {
            link.href = `/report.html?ref=${encodeURIComponent(ref)}`;
            banner.hidden = false;
        }
    } catch {
        // Ignore storage errors in restricted browsing modes
    }
}

function setFieldError(inputEl, errorEl, message) {
    if (errorEl) errorEl.textContent = message || '';
    if (inputEl) {
        if (message) {
            inputEl.setAttribute('aria-invalid', 'true');
        } else {
            inputEl.removeAttribute('aria-invalid');
        }
    }
}

function showAlert(alertEl, type, message) {
    if (!alertEl) return;
    const variant = type === 'success' ? 'is-success' : type === 'info' ? 'is-info' : 'is-error';
    alertEl.textContent = message;
    alertEl.className = `form-alert ${variant}`;
    alertEl.hidden = false;
}

function clearAlert(alertEl) {
    if (!alertEl) return;
    alertEl.textContent = '';
    alertEl.hidden = true;
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// Return today's date in YYYY-MM-DD format (local timezone)
function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function initAstrologyForm() {
    const form = document.getElementById('astrologyForm');
    if (!form) return;

    const dobInput = document.getElementById('dateOfBirth');
    const reasonSelect = document.getElementById('reportReason');
    const otherGroup = document.getElementById('otherReasonGroup');
    const otherInput = document.getElementById('otherReason');
    const submitBtn = document.getElementById('submitReportBtn');
    const submitLabel = submitBtn ? submitBtn.querySelector('.btn-label') : null;
    const alertEl = document.getElementById('formAlert');

    // Prevent picking future dates in the date picker
    const todayStr = getTodayDateString();
    if (dobInput) {
        dobInput.max = todayStr;
    }

    // Show/hide the extra text input when user picks "Other"
    if (reasonSelect && otherGroup && otherInput) {
        reasonSelect.addEventListener('change', () => {
            const isOther = reasonSelect.value === 'Other';
            otherGroup.hidden = !isOther;
            otherInput.required = isOther;
            if (!isOther) {
                otherInput.value = '';
                setFieldError(otherInput, document.getElementById('otherReasonError'), '');
            }
        });
    }

    let isSubmitting = false;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (isSubmitting) return;

        if (!storageEnabled) {
            showAlert(alertEl, 'info', REPORT_DISABLED_MESSAGE);
            return;
        }

        clearAlert(alertEl);

        const fullNameInput = document.getElementById('fullName');
        const countryCodeSelect = document.getElementById('countryCode');
        const phoneInput = document.getElementById('phoneNumber');
        const emailInput = document.getElementById('email');
        const timeInput = document.getElementById('timeOfBirth');
        const birthplaceInput = document.getElementById('birthplace');
        const consentInput = document.getElementById('consent');

        const fullName = fullNameInput.value.trim();
        const countryCode = countryCodeSelect.value;
        const nationalDigits = phoneInput.value.replace(/\D/g, '');
        const email = emailInput.value.trim();
        const dateOfBirth = dobInput.value;
        const timeOfBirth = timeInput.value;
        const birthplace = birthplaceInput.value.trim();
        const reportReason = reasonSelect.value;
        const otherReason = otherInput ? otherInput.value.trim() : '';
        const consent = consentInput.checked;

        let valid = true;

        // Validate Full Name
        if (fullName.length < 2) {
            setFieldError(fullNameInput, document.getElementById('fullNameError'), 'Please enter your full name.');
            valid = false;
        } else {
            setFieldError(fullNameInput, document.getElementById('fullNameError'), '');
        }

        // Validate Phone Number according to selected country code
        const rule = PHONE_RULES[countryCode] || { min: 7, max: 14, label: '7–14 digits' };
        if (nationalDigits.length < rule.min || nationalDigits.length > rule.max) {
            setFieldError(
                phoneInput,
                document.getElementById('phoneError'),
                `Please enter ${rule.label}.`
            );
            valid = false;
        } else {
            setFieldError(phoneInput, document.getElementById('phoneError'), '');
        }

        // Validate Email
        if (!isValidEmail(email)) {
            setFieldError(emailInput, document.getElementById('emailError'), 'Please enter a valid email address.');
            valid = false;
        } else {
            setFieldError(emailInput, document.getElementById('emailError'), '');
        }

        // Validate Date of Birth (must not be in the future)
        if (!dateOfBirth) {
            setFieldError(dobInput, document.getElementById('dateOfBirthError'), 'Please select your date of birth.');
            valid = false;
        } else if (dateOfBirth > getTodayDateString() || dateOfBirth < '1900-01-01') {
            setFieldError(
                dobInput,
                document.getElementById('dateOfBirthError'),
                'Date of birth must be a valid past date.'
            );
            valid = false;
        } else {
            setFieldError(dobInput, document.getElementById('dateOfBirthError'), '');
        }

        // Validate Time of Birth
        if (!timeOfBirth) {
            setFieldError(timeInput, document.getElementById('timeOfBirthError'), 'Please enter your time of birth.');
            valid = false;
        } else {
            setFieldError(timeInput, document.getElementById('timeOfBirthError'), '');
        }

        // Validate Birthplace
        if (birthplace.length < 2) {
            setFieldError(birthplaceInput, document.getElementById('birthplaceError'), 'Please enter your birthplace.');
            valid = false;
        } else {
            setFieldError(birthplaceInput, document.getElementById('birthplaceError'), '');
        }

        // Validate Reason Dropdown
        if (!reportReason) {
            setFieldError(reasonSelect, document.getElementById('reportReasonError'), 'Please select a guidance topic.');
            valid = false;
        } else {
            setFieldError(reasonSelect, document.getElementById('reportReasonError'), '');
        }

        // Validate Other Reason when selected
        if (reportReason === 'Other' && otherReason.length < 3) {
            setFieldError(
                otherInput,
                document.getElementById('otherReasonError'),
                'Please briefly describe what you would like guidance on.'
            );
            valid = false;
        } else if (otherInput) {
            setFieldError(otherInput, document.getElementById('otherReasonError'), '');
        }

        // Validate Consent
        if (!consent) {
            setFieldError(
                consentInput,
                document.getElementById('consentError'),
                'Please confirm your consent to generate and save your report.'
            );
            valid = false;
        } else {
            setFieldError(consentInput, document.getElementById('consentError'), '');
        }

        if (!valid) {
            showAlert(alertEl, 'error', 'Please review the highlighted fields and try again.');
            return;
        }

        // Extract structured userData object
        const userData = {
            fullName,
            phone: `${countryCode}${nationalDigits}`,
            email,
            dateOfBirth,
            timeOfBirth,
            birthplace,
            reportReason,
            otherReason: reportReason === 'Other' ? otherReason : '',
            consent
        };

        // Enter loading state & guard against duplicate clicks
        isSubmitting = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.classList.add('is-loading');
        }
        if (submitLabel) {
            submitLabel.textContent = 'Generating Report…';
        }

        try {
            const response = await fetch('/api/generate-report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData)
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                if (data.errors && typeof data.errors === 'object') {
                    const errorMap = {
                        fullName: [fullNameInput, 'fullNameError'],
                        phone: [phoneInput, 'phoneError'],
                        email: [emailInput, 'emailError'],
                        dateOfBirth: [dobInput, 'dateOfBirthError'],
                        timeOfBirth: [timeInput, 'timeOfBirthError'],
                        birthplace: [birthplaceInput, 'birthplaceError'],
                        reportReason: [reasonSelect, 'reportReasonError'],
                        otherReason: [otherInput, 'otherReasonError'],
                        consent: [consentInput, 'consentError']
                    };
                    Object.entries(data.errors).forEach(([key, msg]) => {
                        const pair = errorMap[key];
                        if (pair) {
                            setFieldError(pair[0], document.getElementById(pair[1]), msg);
                        }
                    });
                }
                showAlert(
                    alertEl,
                    'error',
                    data.message || 'Unable to generate your report right now. Please try again.'
                );
                return;
            }

            // Save ONLY the random report reference token (no personal details!)
            try {
                window.localStorage.setItem(REPORT_REF_KEY, data.reportRef);
            } catch {
                // Continue even if localStorage is disabled
            }

            showAlert(alertEl, 'success', 'Your sample astrology report is ready! Redirecting…');
            setTimeout(() => {
                window.location.href = `/report.html?ref=${encodeURIComponent(data.reportRef)}`;
            }, 600);
        } catch {
            showAlert(
                alertEl,
                'error',
                'Could not reach the server. Please make sure the server is running and try again.'
            );
        } finally {
            isSubmitting = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('is-loading');
            }
            if (submitLabel) {
                submitLabel.textContent = 'Generate My Free Report';
            }
        }
    });
}

// Contact Form validation & submission
function initContactForm() {
    const form = document.getElementById('contactForm');
    if (!form) return;

    const alertEl = document.getElementById('contactAlert');
    const submitBtn = document.getElementById('contactSubmitBtn');
    const submitLabel = submitBtn ? submitBtn.querySelector('.btn-label') : null;
    let isSubmitting = false;

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (isSubmitting) return;

        if (!storageEnabled) {
            showAlert(alertEl, 'info', CONTACT_DISABLED_MESSAGE);
            return;
        }

        clearAlert(alertEl);

        const nameInput = document.getElementById('contactName');
        const emailInput = document.getElementById('contactEmail');
        const messageInput = document.getElementById('contactMessage');

        const name = nameInput.value.trim();
        const email = emailInput.value.trim();
        const message = messageInput.value.trim();

        let valid = true;

        if (name.length < 2) {
            setFieldError(nameInput, document.getElementById('contactNameError'), 'Please enter your name.');
            valid = false;
        } else {
            setFieldError(nameInput, document.getElementById('contactNameError'), '');
        }

        if (!isValidEmail(email)) {
            setFieldError(emailInput, document.getElementById('contactEmailError'), 'Please enter a valid email address.');
            valid = false;
        } else {
            setFieldError(emailInput, document.getElementById('contactEmailError'), '');
        }

        if (message.length < 10) {
            setFieldError(
                messageInput,
                document.getElementById('contactMessageError'),
                'Please enter a message of at least 10 characters.'
            );
            valid = false;
        } else {
            setFieldError(messageInput, document.getElementById('contactMessageError'), '');
        }

        if (!valid) {
            showAlert(alertEl, 'error', 'Please check the highlighted fields before sending.');
            return;
        }

        isSubmitting = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.classList.add('is-loading');
        }
        if (submitLabel) submitLabel.textContent = 'Sending…';

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, message })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                showAlert(alertEl, 'error', data.message || 'Unable to send message right now.');
                return;
            }

            showAlert(alertEl, 'success', data.message);
            form.reset();
        } catch {
            showAlert(alertEl, 'error', 'Could not reach the server. Please try again shortly.');
        } finally {
            isSubmitting = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('is-loading');
            }
            if (submitLabel) submitLabel.textContent = 'Send Message';
        }
    });
}
