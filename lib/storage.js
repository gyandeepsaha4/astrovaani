const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Storage layer
//
// Three modes, chosen from the environment:
//   'supabase' – credentials present: persist to Supabase Postgres (production).
//   'file'     – local development: persist to the private JSON files in data/.
//   'none'     – deployed without credentials: the site still loads normally,
//                but submissions are disabled until storage is configured.
//
// IMPORTANT: the service-role key is a server-only secret. It must never be
// exposed to the browser or committed to Git.
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const isProduction = process.env.NODE_ENV === 'production';

const useSupabase = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

const MODE = useSupabase ? 'supabase' : isProduction ? 'none' : 'file';
const isEnabled = MODE !== 'none';

let supabase = null;
if (MODE === 'supabase') {
    // Loaded lazily so local development works even before the package exists.
    const { createClient } = require('@supabase/supabase-js');
    supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
    });
    console.log('Storage: Supabase (production persistent storage)');
} else if (MODE === 'file') {
    console.log('Storage: local JSON files (development)');
} else {
    console.log(
        'Storage: disabled — report and contact submissions are turned off until ' +
            'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are configured.'
    );
}

function storageUnavailableError() {
    const err = new Error('Persistent storage is not configured.');
    err.code = 'STORAGE_UNAVAILABLE';
    return err;
}

// --------------------------- Local JSON fallback ---------------------------

const DATA_DIR = path.join(__dirname, '..', 'data');
const REPORTS_PATH = path.join(DATA_DIR, 'reports.json');
const CONTACTS_PATH = path.join(DATA_DIR, 'contacts.json');

function ensureLocalFiles() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(REPORTS_PATH)) {
        fs.writeFileSync(REPORTS_PATH, '[]', 'utf8');
    }
    if (!fs.existsSync(CONTACTS_PATH)) {
        fs.writeFileSync(CONTACTS_PATH, '[]', 'utf8');
    }
}

function readLocal(filePath) {
    try {
        ensureLocalFiles();
        const raw = fs.readFileSync(filePath, 'utf8').trim();
        return raw ? JSON.parse(raw) : [];
    } catch (err) {
        console.error(`Error reading ${path.basename(filePath)}:`, err.message);
        return [];
    }
}

function writeLocal(filePath, data) {
    // Created lazily on first write so server startup never touches the disk.
    ensureLocalFiles();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

// ------------------------------ Row mapping --------------------------------

function toReportRow(record) {
    return {
        report_ref: record.reportRef,
        created_at: record.createdAt,
        full_name: record.fullName,
        phone: record.phone,
        email: record.email,
        date_of_birth: record.dateOfBirth,
        time_of_birth: record.timeOfBirth,
        birthplace: record.birthplace,
        report_reason: record.reportReason,
        other_reason: record.otherReason,
        consent: record.consent,
        report: record.report
    };
}

function fromReportRow(row) {
    if (!row) return null;
    return {
        reportRef: row.report_ref,
        createdAt: row.created_at,
        fullName: row.full_name,
        phone: row.phone,
        email: row.email,
        dateOfBirth: row.date_of_birth,
        timeOfBirth: row.time_of_birth,
        birthplace: row.birthplace,
        reportReason: row.report_reason,
        otherReason: row.other_reason,
        consent: row.consent,
        report: row.report
    };
}

function toContactRow(record) {
    return {
        id: record.id,
        created_at: record.createdAt,
        name: record.name,
        email: record.email,
        message: record.message
    };
}

function fromContactRow(row) {
    if (!row) return null;
    return {
        id: row.id,
        createdAt: row.created_at,
        name: row.name,
        email: row.email,
        message: row.message
    };
}

// A duplicate email is surfaced as a typed error so routes can return 409.
function duplicateEmailError() {
    const err = new Error('A report has already been claimed with this email address.');
    err.code = 'DUPLICATE_EMAIL';
    return err;
}

// ------------------------------- Reports -----------------------------------

async function findReportByEmail(email) {
    if (MODE === 'none') return null;
    if (MODE === 'supabase') {
        const { data, error } = await supabase
            .from('reports')
            .select('*')
            .eq('email', email)
            .maybeSingle();
        if (error) throw error;
        return fromReportRow(data);
    }
    const reports = readLocal(REPORTS_PATH);
    return reports.find((item) => item.email === email) || null;
}

async function findReportByRef(reportRef) {
    if (MODE === 'none') return null;
    if (MODE === 'supabase') {
        const { data, error } = await supabase
            .from('reports')
            .select('*')
            .eq('report_ref', reportRef)
            .maybeSingle();
        if (error) throw error;
        return fromReportRow(data);
    }
    const reports = readLocal(REPORTS_PATH);
    return reports.find((item) => item.reportRef === reportRef) || null;
}

async function createReport(record) {
    if (MODE === 'none') throw storageUnavailableError();
    if (MODE === 'supabase') {
        const { data, error } = await supabase
            .from('reports')
            .insert(toReportRow(record))
            .select()
            .single();
        if (error) {
            if (error.code === '23505') throw duplicateEmailError();
            throw error;
        }
        return fromReportRow(data);
    }
    // This check stays inside the same synchronous read/write section so two
    // requests in this Node process cannot both pass the earlier route check.
    const reports = readLocal(REPORTS_PATH);
    if (reports.some((item) => item.email === record.email)) {
        throw duplicateEmailError();
    }
    reports.push(record);
    writeLocal(REPORTS_PATH, reports);
    return record;
}

// Probe only the minimal columns needed to confirm that Supabase is reachable
// and both required tables exist. No personal report or contact data is read.
async function checkHealth() {
    if (MODE === 'none') return false;
    if (MODE === 'file') return true;

    const tables = ['reports', 'contacts'];
    const checks = await Promise.all(tables.map(async (table) => {
        try {
            const { error, status } = await supabase.from(table).select(table === 'reports' ? 'report_ref' : 'id').limit(1);
            if (!error) return true;

            // Log only fixed table names and allowlisted diagnostic metadata.
            // Supabase error messages and request/response contents are omitted.
            const diagnostic = {
                table,
                code: typeof error.code === 'string' && /^[A-Z0-9_-]{1,32}$/.test(error.code)
                    ? error.code
                    : undefined,
                status: Number.isInteger(status) && status >= 100 && status <= 599
                    ? status
                    : undefined
            };
            console.error('Supabase health probe failed:', diagnostic);
            return false;
        } catch (error) {
            console.error('Supabase health probe threw an exception:', {
                table,
                name: error?.name === 'TypeError' ? 'TypeError' : 'Error'
            });
            return false;
        }
    }));

    return checks.every(Boolean);
}

// ------------------------------- Contacts ----------------------------------

async function createContact(record) {
    if (MODE === 'none') throw storageUnavailableError();
    if (MODE === 'supabase') {
        const { data, error } = await supabase
            .from('contacts')
            .insert(toContactRow(record))
            .select()
            .single();
        if (error) throw error;
        return fromContactRow(data);
    }
    const contacts = readLocal(CONTACTS_PATH);
    contacts.push(record);
    writeLocal(CONTACTS_PATH, contacts);
    return record;
}

module.exports = {
    mode: MODE,
    isEnabled,
    isUsingSupabase: useSupabase,
    checkHealth,
    findReportByEmail,
    findReportByRef,
    createReport,
    createContact
};
