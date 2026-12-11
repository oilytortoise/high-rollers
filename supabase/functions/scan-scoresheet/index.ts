// Supabase Edge Function: scan-scoresheet
// Parses printed ten-pin bowling alley scoresheets using Google Gemini Vision API.
// Deploy: `supabase functions deploy scan-scoresheet`
// Secret: `supabase secrets set GEMINI_API_KEY=your_key`

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ScanRequestBody {
  imageBase64?: string;
  mimeType?: string;
  expectedPlayerName?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "GEMINI_API_KEY secret is not configured on this Supabase project.",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const body = (await req.json()) as ScanRequestBody;
    if (!body.imageBase64) {
      return new Response(
        JSON.stringify({ error: "Missing imageBase64 payload." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const cleanBase64 = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const mimeType = body.mimeType || "image/jpeg";

    const prompt = `You are a ten-pin bowling scoresheet OCR expert. Inspect this printed alley scoresheet or overhead monitor photo.
Extract every bowler row visible on the sheet.
${body.expectedPlayerName ? `Note: The uploader's name is likely "${body.expectedPlayerName}".` : ""}

Return ONLY valid JSON matching this schema:
{
  "alleyName": string | null,
  "playedDate": string | null,
  "bowlers": [
    {
      "playerName": string,
      "scratchScore": number,
      "strikes": number,
      "spares": number,
      "opens": number,
      "confidence": number,
      "frames": [
        { "frameNumber": 1, "rolls": ["X"] },
        ... up to frameNumber 10
      ]
    }
  ]
}

Rules for "rolls" per frame:
- Frames 1-9: strike is ["X"]; spare is ["7", "/"]; open is ["7", "2"] or ["-", "-"].
- Frame 10: up to 3 rolls, e.g. ["X", "X", "9"], ["8", "/", "X"], or ["7", "2"].
- "confidence" is between 0 and 1.
- "scratchScore" must be an integer 0..300.`;

    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: cleanBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      },
    );

    if (!geminiResp.ok) {
      const errText = await geminiResp.text();
      return new Response(
        JSON.stringify({ error: `Gemini API failed: ${geminiResp.status}`, detail: errText }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await geminiResp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return new Response(
        JSON.stringify({ error: "Gemini returned an empty response." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const parsed = JSON.parse(rawText);
    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unknown scan error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
