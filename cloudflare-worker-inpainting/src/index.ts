/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
  async fetch(request: Request, env: { AI: any }): Promise<Response> {
	if (request.method === "OPTIONS") {
	  return new Response(null, { headers: corsHeaders() });
	}

	return new Response('Hello World!', { headers: corsHeaders() });
	/*

    const formData = await request.formData();
    const prompt = formData.get("prompt") as string | null;
    const imageFile = formData.get("image") as File | null;
    const maskFile = formData.get("mask") as File | null;

    if (!prompt || !imageFile || !maskFile) {
      return new Response("Missing prompt, image, or mask", { status: 400 });
    }

    const imageArrayBuffer = await imageFile.arrayBuffer();
    const maskArrayBuffer = await maskFile.arrayBuffer();
	
    const inputs = {
      prompt,
      image: [...new Uint8Array(imageArrayBuffer)],
      mask: [...new Uint8Array(maskArrayBuffer)],
	  strength: 1,
      num_steps: 20,
    };

    const response = await env.AI.run("@cf/runwayml/stable-diffusion-v1-5-inpainting", inputs);

    return new Response(response as ArrayBuffer, {
      headers: {
        "content-type": "image/png",
		...corsHeaders()
      },
    });*/
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, Cache-Control, X-Requested-With",
    "Access-Control-Max-Age": "86400",
  };
}

/*
export default {
	async fetch(request, env, ctx): Promise<Response> {
		return new Response('Hello World!');
	},
} satisfies ExportedHandler<Env>;*/
