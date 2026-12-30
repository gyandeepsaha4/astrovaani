// Load local .env (no-op on Vercel, where env vars are injected for you).
// Must run before ./lib/storage so Supabase credentials are available.
try {
    require('dotenv').config();
} catch (err) {
    // dotenv is optional; environment variables may already be provided.
}

const express = require('express');
const path = require('path');
const crypto = require('crypto');

const storage = require('./lib/storage');
const { createRateLimiter } = require('./lib/rate-limit');
// Curated static dataset: required (not read via fs) so it is bundled
// automatically into the Vercel serverless function.
const astrologyData = require('./data/astrology-data.json');

const app = express();
const PORT = process.env.PORT || 3000;
const isDev = process.env.NODE_ENV !== 'production';

// Vercel forwards the client address through one trusted proxy. Local requests
// use the socket address directly and do not trust caller-supplied X-Forwarded-For.
if (process.env.VERCEL) app.set('trust proxy', 1);

// Only the public folder is served statically; submissions are never exposed.
const PUBLIC_DIR = path.join(__dirname, 'public');

// Enable browser live reload during local development
if (isDev) {
    try {
        const livereload = require('livereload');
        const connectLivereload = require('connect-livereload');

        const liveReloadServer = livereload.createServer({
            exts: ['html', 'css', 'js', 'svg', 'png', 'jpg', 'jpeg', 'webp'],
            delay: 150
        });
        liveReloadServer.watch(PUBLIC_DIR);

        app.use(connectLivereload());

        liveReloadServer.server.once('connection', () => {
            setTimeout(() => {
                liveReloadServer.refresh('/');
            }, 100);
        });
    } catch (err) {
        console.warn('Live reload skipped:', err.message);
    }
}

// Security headers (lightweight, beginner-friendly defaults)
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

// Serve ONLY the public folder (never expose /data)
app.use(express.static(PUBLIC_DIR));

const reportSubmissionLimit = createRateLimiter({
    limit: 5,
    windowMs: 15 * 60 * 1000,
    message: 'Too many report requests. Please wait a little before trying again.'
});
const contactSubmissionLimit = createRateLimiter({
    limit: 10,
    windowMs: 15 * 60 * 1000,
    message: 'Too many contact messages. Please wait a little before trying again.'
});

// Run limits before JSON parsing so repeated requests do not keep consuming
// parser work. The next middleware parses accepted request bodies.
app.post('/api/generate-report', reportSubmissionLimit);
app.post('/api/contact', contactSubmissionLimit);

// Middleware to parse accepted JSON requests safely
app.use(express.json({ limit: '100kb' }));

// Sanitize plain text strings (remove control chars and trim)
function sanitizeText(value, maxLength = 200) {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLength);
}

// Allowed report reasons (matches the frontend dropdown)
const ALLOWED_REASONS = [
    'Career & Job',
    'Education & Studies',
    'Love & Relationships',
    'Marriage & Compatibility',
    'Business & Entrepreneurship',
    'Money & Finances',
    'Family & Personal Life',
    'Health & Wellbeing',
    'Future Predictions',
    'General Curiosity',
    'Other'
];

// Basic email validation
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// Validate phone number with country code (E.164 style: + followed by 7 to 15 digits)
function isValidPhone(phone) {
    const cleaned = phone.replace(/[\s\-()]/g, '');
    return /^\+[1-9]\d{6,14}$/.test(cleaned);
}

// Validate date of birth (YYYY-MM-DD, real date, not in the future)
function isValidBirthDate(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return false;
    }
    const today = new Date();
    const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    return date.getTime() <= todayUtc && year >= 1900;
}

// Validate 24-hour birth time (HH:MM)
function isValidTime(timeStr) {
    return /^([01]\d|2[0-3]):([0-5]\d)$/.test(timeStr);
}

// Determine Western zodiac sun sign from birth month and day
// NOTE: This is a date-based Western sun sign match for the sample report,
// NOT a true Vedic Janam Kundli / sidereal ascendant / Nakshatra calculation.
function getWesternZodiacSignId(dateStr) {
    const [, month, day] = dateStr.split('-').map(Number);
    if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return 'aries';
    if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return 'taurus';
    if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return 'gemini';
    if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return 'cancer';
    if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return 'leo';
    if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return 'virgo';
    if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return 'libra';
    if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return 'scorpio';
    if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return 'sagittarius';
    if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return 'capricorn';
    if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return 'aquarius';
    return 'pisces';
}

// Build a public-safe report view (omits raw email & phone)
function buildPublicReport(record) {
    return {
        reportRef: record.reportRef,
        createdAt: record.createdAt,
        fullName: record.fullName,
        dateOfBirth: record.dateOfBirth,
        timeOfBirth: record.timeOfBirth,
        birthplace: record.birthplace,
        reportReason: record.reportReason,
        otherReason: record.otherReason,
        isSampleReport: true,
        zodiac: record.report.zodiac,
        guidance: record.report.guidance
    };
}

// Health check endpoint (also tells the frontend whether storage is configured)
app.get('/api/health', async (req, res) => {
    const storageHealthy = await storage.checkHealth();
    res.json({
        status: 'ok',
        app: 'AstroVaani',
        storage: {
            mode: storage.mode,
            enabled: storageHealthy,
            healthy: storageHealthy
        }
    });
});

// Shared response for write endpoints when persistent storage is not configured.
const STORAGE_UNAVAILABLE_MESSAGE =
    'Report generation is temporarily unavailable while we finish setting up secure, ' +
    'permanent storage. The site is fully viewable, and this feature will be enabled shortly.';

// POST /api/generate-report
// Validates user details, enforces one-time free report per email, and stores submission privately.
app.post('/api/generate-report', async (req, res) => {
    // Permanent storage not configured: the site still loads, but reports are disabled.
    if (!storage.isEnabled) {
        return res.status(503).json({
            success: false,
            code: 'STORAGE_UNAVAILABLE',
            message: STORAGE_UNAVAILABLE_MESSAGE
        });
    }

    const body = req.body || {};

    const fullName = sanitizeText(body.fullName, 100);
    const phone = sanitizeText(body.phone, 25).replace(/[\s\-()]/g, '');
    const email = sanitizeText(body.email, 150).toLowerCase();
    const dateOfBirth = sanitizeText(body.dateOfBirth, 10);
    const timeOfBirth = sanitizeText(body.timeOfBirth, 5);
    const birthplace = sanitizeText(body.birthplace, 120);
    const reportReason = sanitizeText(body.reportReason, 60);
    const otherReason = sanitizeText(body.otherReason, 160);
    const consent = body.consent === true;

    const errors = {};

    if (!fullName || fullName.length < 2) {
        errors.fullName = 'Please enter your full name (at least 2 characters).';
    }
    if (!phone || !isValidPhone(phone)) {
        errors.phone = 'Please enter a valid phone number including the country code.';
    }
    if (!email || !isValidEmail(email)) {
        errors.email = 'Please enter a valid email address.';
    }
    if (!dateOfBirth || !isValidBirthDate(dateOfBirth)) {
        errors.dateOfBirth = 'Please enter a valid date of birth (not in the future).';
    }
    if (!timeOfBirth || !isValidTime(timeOfBirth)) {
        errors.timeOfBirth = 'Please provide a valid time of birth.';
    }
    if (!birthplace || birthplace.length < 2) {
        errors.birthplace = 'Please enter your birthplace.';
    }
    if (!reportReason || !ALLOWED_REASONS.includes(reportReason)) {
        errors.reportReason = 'Please select what you would like guidance on.';
    }
    if (reportReason === 'Other' && otherReason.length < 3) {
        errors.otherReason = 'Please briefly describe your reason for seeking a report.';
    }
    if (!consent) {
        errors.consent = 'Please confirm consent so we can generate and save your sample report.';
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({
            success: false,
            message: 'Please correct the highlighted fields and try again.',
            errors
        });
    }

    // One-time free report check (email is the prototype identity key)
    // NOTE: We intentionally do NOT return the existing report to someone who only enters the email.
    let existing;
    try {
        existing = await storage.findReportByEmail(email);
    } catch (err) {
        console.error('Error checking existing report:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Unable to process your request right now. Please try again shortly.'
        });
    }
    if (existing) {
        return res.status(409).json({
            success: false,
            code: 'ALREADY_CLAIMED',
            message:
                'A free sample report has already been claimed with this email address. For your privacy, existing reports cannot be retrieved solely by entering an email. If you generated it on this browser, use the "View My Saved Report" link above.'
        });
    }

    // Match sign + guidance from the bundled astrology dataset
    if (!astrologyData || !Array.isArray(astrologyData.zodiacSigns)) {
        return res.status(500).json({
            success: false,
            message: 'Astrology dataset is currently unavailable. Please try again shortly.'
        });
    }

    const signId = getWesternZodiacSignId(dateOfBirth);
    const zodiac = astrologyData.zodiacSigns.find((sign) => sign.id === signId);
    const guidance =
        (astrologyData.reasonGuidance && astrologyData.reasonGuidance[reportReason]) ||
        astrologyData.reasonGuidance['General Curiosity'];

    if (!zodiac) {
        return res.status(500).json({
            success: false,
            message: 'Unable to match your birth date with our sample dataset.'
        });
    }

    // Create a non-guessable report reference token for returning browser access
    const reportRef = crypto.randomBytes(16).toString('hex');

    const newRecord = {
        reportRef,
        createdAt: new Date().toISOString(),
        fullName,
        phone,
        email,
        dateOfBirth,
        timeOfBirth,
        birthplace,
        reportReason,
        otherReason: reportReason === 'Other' ? otherReason : '',
        consent: true,
        report: {
            zodiac,
            guidance
        }
    };

    try {
        await storage.createReport(newRecord);
    } catch (err) {
        if (err.code === 'DUPLICATE_EMAIL') {
            return res.status(409).json({
                success: false,
                code: 'ALREADY_CLAIMED',
                message:
                    'A free sample report has already been claimed with this email address. For your privacy, existing reports cannot be retrieved solely by entering an email. If you generated it on this browser, use the "View My Saved Report" link above.'
            });
        }
        console.error('Error saving report:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Unable to save your report right now. Please try again shortly.'
        });
    }

    return res.status(201).json({
        success: true,
        message: 'Your personalized sample report has been generated.',
        reportRef,
        report: buildPublicReport(newRecord)
    });
});

// GET /api/report/:reportRef
// Retrieves a previously generated report ONLY via its random reportRef token (never by email).
app.get('/api/report/:reportRef', async (req, res) => {
    const reportRef = sanitizeText(req.params.reportRef, 64);

    if (!/^[a-f0-9]{32}$/.test(reportRef)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid report reference.'
        });
    }

    let record;
    try {
        record = await storage.findReportByRef(reportRef);
    } catch (err) {
        console.error('Error loading report:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Unable to load the report right now. Please try again shortly.'
        });
    }

    if (!record) {
        return res.status(404).json({
            success: false,
            message: 'No report was found for this reference.'
        });
    }

    return res.json({
        success: true,
        report: buildPublicReport(record)
    });
});

// POST /api/contact
// Validates and stores contact form messages privately.
app.post('/api/contact', async (req, res) => {
    // Permanent storage not configured: the site still loads, but messages can't be saved.
    if (!storage.isEnabled) {
        return res.status(503).json({
            success: false,
            code: 'STORAGE_UNAVAILABLE',
            message:
                'Our contact form is temporarily unavailable while we finish setting up ' +
                'secure, permanent storage. Please try again shortly.'
        });
    }

    const body = req.body || {};

    const name = sanitizeText(body.name, 100);
    const email = sanitizeText(body.email, 150).toLowerCase();
    const message = sanitizeText(body.message, 1500);

    const errors = {};

    if (!name || name.length < 2) {
        errors.name = 'Please enter your name.';
    }
    if (!email || !isValidEmail(email)) {
        errors.email = 'Please enter a valid email address.';
    }
    if (!message || message.length < 10) {
        errors.message = 'Please write a message of at least 10 characters.';
    }

    if (Object.keys(errors).length > 0) {
        return res.status(400).json({
            success: false,
            message: 'Please check the highlighted contact fields.',
            errors
        });
    }

    try {
        await storage.createContact({
            id: crypto.randomBytes(8).toString('hex'),
            createdAt: new Date().toISOString(),
            name,
            email,
            message
        });
    } catch (err) {
        console.error('Error saving contact message:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Unable to send your message right now. Please try again shortly.'
        });
    }

    return res.status(201).json({
        success: true,
        message: 'Thank you for reaching out. Your message has been received by the AstroVaani team.'
    });
});

// Clean 404 for unknown API endpoints
app.use('/api/*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found.'
    });
});

// Handle malformed JSON errors gracefully
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            success: false,
            message: 'Invalid JSON request payload.'
        });
    }
    console.error('Server error:', err);
    return res.status(500).json({
        success: false,
        message: 'An unexpected server error occurred.'
    });
});

// Start a local HTTP server only when this file is run directly (npm start /
// npm run dev). On Vercel the app is imported and invoked as a serverless
// handler, so listening must be skipped there.
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`AstroVaani server running at http://localhost:${PORT}`);
        if (isDev) {
            console.log('Live reload is active for files inside /public.');
        }
    });
}

module.exports = app;
