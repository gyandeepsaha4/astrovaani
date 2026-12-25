/* ==========================================================================
   AstroVaani – Report Page Loader & Renderer
   ========================================================================== */

const REPORT_REF_KEY = 'astrovaani_report_ref';

document.addEventListener('DOMContentLoaded', () => {
    bindPrintButtons();
    loadReport();
});

function bindPrintButtons() {
    const topBtn = document.getElementById('printReportBtn');
    const bottomBtn = document.getElementById('printReportBtnBottom');

    [topBtn, bottomBtn].forEach((btn) => {
        if (btn) {
            btn.addEventListener('click', () => window.print());
        }
    });
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3) return dateStr;
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

function formatTime(timeStr) {
    if (!timeStr) return '—';
    const [hours, minutes] = timeStr.split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return timeStr;
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHour = hours % 12 === 0 ? 12 : hours % 12;
    return `${displayHour}:${String(minutes).padStart(2, '0')} ${period}`;
}

function showError(message) {
    const loadingEl = document.getElementById('reportLoading');
    const contentEl = document.getElementById('reportContent');
    const errorEl = document.getElementById('reportError');
    const errorMsg = document.getElementById('reportErrorMessage');

    if (loadingEl) loadingEl.hidden = true;
    if (contentEl) contentEl.hidden = true;
    if (errorMsg && message) errorMsg.textContent = message;
    if (errorEl) errorEl.hidden = false;
}

function renderReport(report) {
    const loadingEl = document.getElementById('reportLoading');
    const errorEl = document.getElementById('reportError');
    const contentEl = document.getElementById('reportContent');
    const zodiac = report.zodiac || {};

    // Force monochrome text presentation (\uFE0E) so Windows does not render purple emoji tiles
    const rawSymbol = zodiac.symbol || '✦';
    document.getElementById('zodiacSymbol').textContent = `${rawSymbol}\uFE0E`;
    document.getElementById('reportGreeting').textContent = `Namaste, ${report.fullName}`;
    document.getElementById('zodiacName').textContent = zodiac.name || 'Zodiac';
    document.getElementById('zodiacMetaLine').textContent = [
        zodiac.dateRange,
        zodiac.element ? `${zodiac.element} Element` : '',
        zodiac.rulingPlanet ? `Ruled by ${zodiac.rulingPlanet}` : ''
    ]
        .filter(Boolean)
        .join('  •  ');

    document.getElementById('metaDob').textContent = formatDate(report.dateOfBirth);
    document.getElementById('metaTime').textContent = formatTime(report.timeOfBirth);
    document.getElementById('metaPlace').textContent = report.birthplace || '—';
    document.getElementById('metaReason').textContent = report.reportReason || '—';

    document.getElementById('personalitySummary').textContent = zodiac.personalitySummary || '';

    // Render personality trait pills safely via textContent
    const traitsContainer = document.getElementById('traitsList');
    traitsContainer.innerHTML = '';
    if (Array.isArray(zodiac.personalityTraits)) {
        zodiac.personalityTraits.forEach((trait) => {
            const pill = document.createElement('span');
            pill.className = 'trait-pill';
            pill.textContent = trait;
            traitsContainer.appendChild(pill);
        });
    }

    document.getElementById('luckyColour').textContent = zodiac.luckyColour || '—';
    document.getElementById('luckyNumber').textContent =
        zodiac.luckyNumber !== undefined ? String(zodiac.luckyNumber) : '—';

    document.getElementById('careerTendencies').textContent = zodiac.careerTendencies || '';
    document.getElementById('relationshipTendencies').textContent = zodiac.relationshipTendencies || '';

    document.getElementById('guidanceCategoryTitle').textContent = report.reportReason || 'Your Focus';
    const customLine = document.getElementById('customReasonLine');
    const customText = document.getElementById('customReasonText');
    if (report.reportReason === 'Other' && report.otherReason) {
        customText.textContent = report.otherReason;
        customLine.hidden = false;
    } else {
        customLine.hidden = true;
    }

    document.getElementById('guidanceText').textContent = report.guidance || '';
    document.getElementById('generalInterpretation').textContent = zodiac.generalInterpretation || '';

    if (loadingEl) loadingEl.hidden = true;
    if (errorEl) errorEl.hidden = true;
    if (contentEl) contentEl.hidden = false;
}

async function loadReport() {
    const params = new URLSearchParams(window.location.search);
    let reportRef = params.get('ref');

    if (!reportRef) {
        try {
            reportRef = window.localStorage.getItem(REPORT_REF_KEY);
        } catch {
            reportRef = null;
        }
    }

    if (!reportRef || !/^[a-f0-9]{32}$/.test(reportRef)) {
        showError(
            'No saved report reference was found in this browser. Claim your complimentary sample report from the home page to view your insights.'
        );
        return;
    }

    try {
        const response = await fetch(`/api/report/${encodeURIComponent(reportRef)}`);
        const data = await response.json();

        if (!response.ok || !data.success || !data.report) {
            showError(data.message || 'We could not load this astrology report.');
            return;
        }

        // Persist only the random reference token locally
        try {
            window.localStorage.setItem(REPORT_REF_KEY, reportRef);
        } catch {
            // Ignore storage errors
        }

        renderReport(data.report);
    } catch {
        showError('Unable to reach the AstroVaani server right now. Please try again shortly.');
    }
}
