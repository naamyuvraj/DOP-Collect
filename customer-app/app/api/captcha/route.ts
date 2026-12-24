import { NextResponse } from "next/server";
import { createWorker } from "tesseract.js";
import path from "path";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

let workerPromise: Promise<any> | null = null;

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const workerPath = path.join(
        process.cwd(),
        "node_modules/tesseract.js/src/worker-script/node/index.js"
      );
      const worker = await createWorker("eng", 1, {
        workerPath,
      });
      await worker.setParameters({
        tessedit_char_whitelist: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
        tessedit_pageseg_mode: 7 as any, // Single uniform line / word
      });
      return worker;
    })();
  }
  return workerPromise;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { image, variants } = body || {};

    const imagesToProcess: string[] = [];
    if (Array.isArray(variants) && variants.length > 0) {
      variants.forEach((v) => {
        if (typeof v === "string" && v.length > 50) imagesToProcess.push(v);
      });
    }
    if (image && typeof image === "string" && !imagesToProcess.includes(image)) {
      imagesToProcess.unshift(image);
    }

    if (imagesToProcess.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Missing image or variants" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const worker = await getWorker();
    const candidateReads: { text: string; conf: number }[] = [];

    for (const imgStr of imagesToProcess) {
      try {
        const base64Data = imgStr.replace(/^data:image\/\w+;base64,/, "");
        const buffer = Buffer.from(base64Data, "base64");
        const ret = await worker.recognize(buffer);
        const cleaned = (ret.data?.text || "").replace(/[^A-Za-z0-9]/g, "").trim();
        const conf = ret.data?.confidence || 0;

        if (cleaned.length >= 4 && cleaned.length <= 8) {
          candidateReads.push({ text: cleaned, conf });
        }
      } catch (err) {
        console.warn("[Captcha OCR API] Variant recognize error:", err);
      }
    }

    // Tally candidate reads (case-insensitive tally, pick best spelling)
    const tally: Record<string, { spellings: string[]; totalConf: number }> = {};
    for (const cand of candidateReads) {
      const key = cand.text.toUpperCase();
      if (!tally[key]) {
        tally[key] = { spellings: [], totalConf: 0 };
      }
      tally[key].spellings.push(cand.text);
      tally[key].totalConf += cand.conf;
    }

    let bestGuess = "";
    let bestVotes = 0;
    let bestAvgConf = 0;

    for (const [key, data] of Object.entries(tally)) {
      const votes = data.spellings.length;
      const avgConf = data.totalConf / votes;

      if (votes > bestVotes || (votes === bestVotes && avgConf > bestAvgConf)) {
        bestVotes = votes;
        bestAvgConf = avgConf;
        bestGuess = data.spellings[0];
      }
    }

    // Fallback if no multi-vote candidate
    if (!bestGuess && candidateReads.length > 0) {
      // Pick highest confidence read
      candidateReads.sort((a, b) => b.conf - a.conf);
      bestGuess = candidateReads[0].text;
      bestAvgConf = candidateReads[0].conf;
      bestVotes = 1;
    }

    console.log(
      `[Captcha OCR API] Result: "${bestGuess}" (votes: ${bestVotes}/${candidateReads.length}, conf: ${Math.round(
        bestAvgConf
      )}%)`
    );

    return NextResponse.json(
      {
        ok: true,
        captcha: bestGuess,
        confidence: Math.round(bestAvgConf),
        votes: bestVotes,
        reads: candidateReads.map((r) => r.text),
      },
      { headers: CORS_HEADERS }
    );
  } catch (error: any) {
    console.error("[Captcha OCR API] Error:", error);
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
