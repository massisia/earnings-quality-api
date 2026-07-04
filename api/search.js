const Anthropic = require("@anthropic-ai/sdk");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const { query, data, stats } = req.body;

  if (!query) {
    return res.status(400).json({ error: "No query provided" });
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const avgScore = stats && stats.universeAvg ? stats.universeAvg : "0.306";
  const totalCompanies = stats && stats.totalCompanies ? stats.totalCompanies : 469;
  const sectorAverages = stats && stats.sectorAverages ? stats.sectorAverages : {};

  const topMatches = (data || []).slice(0, 5).map(function(d) {
    return {
      ticker: d.ticker,
      company: d.Security,
      sector: d["GICS Sector"],
      score: d.earnings_quality_score,
      ccr: d.cash_conversion_ratio,
      accrual: d.accrual_ratio
    };
  });

  var promptText = "You are a senior financial analyst at a bulge bracket investment bank presenting findings to a managing director. You speak in conclusions, not process.\n\n";
  promptText += "DATASET CONTEXT:\n";
  promptText += "- 469 S&P 500 companies scored on earnings quality (0 to 1 scale)\n";
  promptText += "- Universe average: " + avgScore + "\n";
  promptText += "- Sector averages: " + JSON.stringify(sectorAverages) + "\n";
  promptText += "- Scoring: Cash Conversion Ratio + Accrual Ratio (higher = more cash-backed earnings)\n\n";
  promptText += "QUERY: " + query + "\n\n";
  promptText += "RELEVANT COMPANIES:\n" + JSON.stringify(topMatches, null, 2) + "\n\n";
  promptText += "YOUR JOB:\n";
  promptText += "1. Determine what filters to apply from the query\n";
  promptText += "2. Write a 2-sentence finding that directly answers the question\n";
  promptText += "3. Write a 1-2 sentence insight naming the standout company with specific metrics\n\n";
  promptText += "RULES:\n";
  promptText += "- Never mention filters, filtering, or data processing\n";
  promptText += "- Never say Filtered to or No filters were applied\n";
  promptText += "- Start with the answer, not the method\n";
  promptText += "- The universe average is always " + avgScore + "\n\n";
  promptText += "OUTPUT FORMAT - respond with ONLY valid JSON, no markdown:\n";
  promptText += '{"filters": {}, "response": "...", "insight": "..."}';

  var messageResult = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 500,
    temperature: 0,
    messages: [{ role: "user", content: promptText }]
  });

  var text = messageResult.content[0].text.trim();
  var clean = text.replace(/```json|```/g, "").trim();

  try {
    var result = JSON.parse(clean);
    if (result.response) {
      result.response = result.response
        .replace(/^Filtered to [^,]+,\s*/i, "")
        .replace(/^No filters were applied[^.]+\.\s*/i, "")
        .replace(/^Filtering to [^,]+,\s*/i, "");
      result.response = result.response.charAt(0).toUpperCase() + result.response.slice(1);
    }
    return res.status(200).json(result);
  } catch (e) {
    return res.status(500).json({ error: "Could not parse response", raw: text });
  }
};