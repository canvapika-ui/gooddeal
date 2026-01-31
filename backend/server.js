import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { randomUUID } from "crypto";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const BASE_URL = "https://api.sandbox.pawapay.io";
const TOKEN = process.env.PAWAPAY_TOKEN;

function mapProvider(operator) {
  if (operator === "mtn") return "MTN_MOMO_CMR";
  if (operator === "orange") return "ORANGE_CMR";
  return null;
}

// user inputs 6XXXXXXXX -> pawaPay expects E.164 (for CM we'll send 2376XXXXXXXX)
function toE164Cameroon(phoneDigits) {
  const digits = (phoneDigits || "").replace(/\D/g, "");
  if (/^6\d{8}$/.test(digits)) return `237${digits}`;
  return digits;
}

app.get("/", (_req, res) => res.json({ ok: true, message: "GoodDeal backend OK" }));

app.post("/api/deposit", async (req, res) => {
  try {
    if (!TOKEN) {
      return res.status(500).json({ ok: false, error: "PAWAPAY_TOKEN manquant (backend/.env)" });
    }

    const { amountXaf, operator, phoneNumber, planTitle } = req.body;

    const provider = mapProvider(operator);
    if (!provider) return res.status(400).json({ ok: false, error: "Opérateur invalide" });

    const amount = String(amountXaf);
    if (!/^\d+$/.test(amount) || Number(amount) <= 0) {
      return res.status(400).json({ ok: false, error: "Montant invalide" });
    }

    const phoneE164 = toE164Cameroon(phoneNumber);
    if (!phoneE164) return res.status(400).json({ ok: false, error: "Numéro invalide" });

    const depositId = randomUUID();
    const clientReferenceId = `GOODDEAL-${Date.now()}`;

    const payload = {
      depositId,
      payer: {
        type: "MMO",
        accountDetails: {
          phoneNumber: phoneE164,
          provider
        }
      },
      amount,
      currency: "XAF",
      clientReferenceId,
      customerMessage: "GoodDeal",
      metadata: [{ plan: planTitle || "PLAN" }]
    };

    const r = await fetch(`${BASE_URL}/v2/deposits`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(r.status).json({ ok: false, error: "Erreur pawaPay /deposits", details: data });
    }

    res.json({ ok: true, depositId, pawapay: data });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Erreur serveur", details: String(e?.message || e) });
  }
});

app.get("/api/deposit-status/:depositId", async (req, res) => {
  try {
    if (!TOKEN) {
      return res.status(500).json({ ok: false, error: "PAWAPAY_TOKEN manquant (backend/.env)" });
    }

    const { depositId } = req.params;

    const r = await fetch(`${BASE_URL}/v2/deposits/${depositId}`, {
      headers: { Authorization: `Bearer ${TOKEN}` }
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return res.status(r.status).json({ ok: false, error: "Erreur pawaPay status", details: data });
    }

    res.json({ ok: true, status: data?.status || "UNKNOWN", pawapay: data });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Erreur serveur", details: String(e?.message || e) });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Backend: http://localhost:${PORT}`));
