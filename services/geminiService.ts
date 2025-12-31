import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export const getPropertyInsights = async (propertyName: string): Promise<string> => {
  if (!apiKey) {
    return "API Key is missing. Unable to fetch insights.";
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Provide a short, engaging 2-sentence summary of why someone should visit the National Trust property: "${propertyName}". Include one specific highlight or hidden gem.`,
    });
    return response.text || "No insights available.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Could not retrieve property details at this time.";
  }
};

export const suggestItinerary = async (visitedProperties: string[], targetRegion: string): Promise<string> => {
    if (!apiKey) return "API Key missing.";
    
    try {
        const prompt = `
        I am planning a trip to the ${targetRegion} region.
        I have already visited: ${visitedProperties.join(', ')}.
        Suggest 3 other National Trust properties in or near ${targetRegion} that I haven't visited yet.
        Format the response as a simple bulleted list with a brief reason for each.
        `;

        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt
        });
        return response.text || "Unable to generate itinerary.";
    } catch (error) {
        console.error("Gemini Itinerary Error:", error);
        return "Could not generate itinerary.";
    }
}