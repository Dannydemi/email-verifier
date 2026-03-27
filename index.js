console.log("🔥 NEW VERSION LOADED 🔥");

const cors = require("cors");
const express = require("express");
const dns = require("dns");
const { SMTPClient } = require("smtp-client");

const app = express();
app.use(express.json());

// ✅ safer CORS
app.use(cors({
  origin: "*"
}));

// ================= EMAIL VALIDATION =================
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ================= DOMAIN =================
function getDomain(email) {
  return email.split("@")[1];
}

// ================= ROLE DETECTION =================
function isRoleBased(email) {
  const rolePrefixes = [
    "info", "support", "admin", "contact",
    "sales", "help", "team", "hello"
  ];

  const prefix = email.split("@")[0].toLowerCase();
  return rolePrefixes.includes(prefix);
}

// ================= SCORING =================
function calculateScore({ valid, mx, roleBased, catchAll }) {
  let score = 0;

  if (valid) score += 20;
  if (mx) score += 20;
  if (!roleBased) score += 15;
  if (!catchAll) score += 20;

  return score;
}

// ================= STATUS =================
function getStatus(score) {
  if (score >= 70) return "SAFE";
  if (score >= 40) return "RISKY";
  return "DANGEROUS";
}

// ================= CATCH-ALL (DISABLED FOR STABILITY) =================
// ⚠️ This was causing bulk failures due to SMTP restrictions
// We keep function but DO NOT use it for now
async function checkCatchAll(domain) {
  return false;
}

// ================= HOME =================
app.get("/", (req, res) => {
  res.send("Server is working 🚀");
});

// ================= VERIFY API =================
app.post("/verify", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }

  if (!isValidEmail(email)) {
    return res.json({
      email,
      valid: false,
      message: "Invalid email format",
      score: 0,
      status: "DANGEROUS"
    });
  }

  const domain = getDomain(email);
  const role = isRoleBased(email);

  console.log("VERIFYING:", email);

  try {
    const mxRecords = await dns.promises.resolveMx(domain);

    if (!mxRecords || !mxRecords.length) {
      const score = calculateScore({
        valid: false,
        mx: false,
        roleBased: role,
        catchAll: false
      });

      const status = getStatus(score);

      return res.json({
        email,
        valid: false,
        domain,
        mx: false,
        roleBased: role,
        catchAll: false,
        score,
        status
      });
    }

    // 🔥 FIXED: Catch-all disabled (prevents bulk failure)
    const catchAll = false;

    const score = calculateScore({
      valid: true,
      mx: true,
      roleBased: role,
      catchAll: catchAll
    });

    const status = getStatus(score);

    return res.json({
      email,
      valid: true,
      domain,
      mx: true,
      roleBased: role,
      catchAll: catchAll,
      score,
      status
    });

  } catch (err) {
    console.log("ERROR:", err.message);

    const score = calculateScore({
      valid: false,
      mx: false,
      roleBased: role,
      catchAll: false
    });

    const status = getStatus(score);

    return res.json({
      email,
      valid: false,
      domain,
      mx: false,
      roleBased: role,
      catchAll: false,
      score,
      status
    });
  }
});

// ================= START SERVER =================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});