/**
 * Every tool and model weight the scene engines may run, with the licence
 * that allows it in a commercial product. A sidecar or worker only loads
 * what is `allowed` here; the blocked list exists so nobody "upgrades" to a
 * model whose licence breaks the product (territory bans, revenue caps,
 * non-commercial weights). ADR-003 holds the reading behind each entry.
 */

export const LICENSE_VERDICTS = ['allowed', 'conditional', 'blocked'] as const;
export type LicenseVerdict = (typeof LICENSE_VERDICTS)[number];

export const LICENSED_COMPONENT_KINDS = ['renderer', 'model', 'tool', 'assets'] as const;
export type LicensedComponentKind = (typeof LICENSED_COMPONENT_KINDS)[number];

export interface LicensedComponent {
  readonly id: string;
  readonly kind: LicensedComponentKind;
  /** SPDX id when there is one, the licence name otherwise. */
  readonly license: string;
  readonly verdict: LicenseVerdict;
  /** Why it is conditional or blocked; empty for plain permissive licences. */
  readonly conditions: string;
  readonly sourceUrl: string;
}

export const LICENSE_MANIFEST: readonly LicensedComponent[] = [
  { id: 'napi-rs-canvas', kind: 'renderer', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/Brooooooklyn/canvas' },
  { id: 'revideo', kind: 'renderer', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/redotvideo/revideo' },
  { id: 'dotlottie-web', kind: 'renderer', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/LottieFiles/dotlottie-web' },
  { id: 'rhubarb-lip-sync', kind: 'tool', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/DanielSWolf/rhubarb-lip-sync' },
  { id: 'manim-community', kind: 'renderer', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/ManimCommunity/manim' },
  { id: 'diffusers', kind: 'tool', license: 'Apache-2.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/huggingface/diffusers' },
  { id: 'wan2.2-ti2v-5b', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers' },
  { id: 'wan2.2-i2v-a14b', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://huggingface.co/Wan-AI/Wan2.2-I2V-A14B-Diffusers' },
  { id: 'wan2.2-t2v-a14b', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B-Diffusers' },
  { id: 'longcat-video', kind: 'model', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/meituan-longcat/LongCat-Video' },
  { id: 'wan2.1-i2v-14b-480p', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Base weights of InfiniteTalk.', sourceUrl: 'https://huggingface.co/Wan-AI/Wan2.1-I2V-14B-480P' },
  { id: 'chinese-wav2vec2-base', kind: 'model', license: 'MIT', verdict: 'allowed', conditions: 'Audio encoder of InfiniteTalk.', sourceUrl: 'https://huggingface.co/TencentGameMate/chinese-wav2vec2-base' },
  { id: 'infinitetalk', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/MeiGen-AI/InfiniteTalk' },
  { id: 'musetalk-1.5', kind: 'model', license: 'MIT', verdict: 'allowed', conditions: 'Use the MIT face detector bundle, never InsightFace weights.', sourceUrl: 'https://github.com/TMElyralab/MuseTalk' },
  { id: 'rife-ncnn-vulkan', kind: 'tool', license: 'MIT', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/nihui/rife-ncnn-vulkan' },
  { id: 'realesrgan-ncnn-vulkan', kind: 'tool', license: 'BSD-3-Clause', verdict: 'allowed', conditions: '', sourceUrl: 'https://github.com/xinntao/Real-ESRGAN' },
  { id: 'chatterbox-multilingual', kind: 'model', license: 'MIT', verdict: 'allowed', conditions: 'Local voice cloning; keep the Perth watermark and clone only with the speaker consent.', sourceUrl: 'https://github.com/resemble-ai/chatterbox' },
  { id: 'qwen-image-edit', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Avatar shots edited from the anchor (GPU worker).', sourceUrl: 'https://huggingface.co/Qwen/Qwen-Image-Edit' },
  { id: 'flux.1-schnell', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Avatar anchor candidates from text (GPU worker).', sourceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-schnell' },
  { id: 'birefnet', kind: 'model', license: 'MIT', verdict: 'allowed', conditions: 'Background matte of avatar shots, general and lite weights.', sourceUrl: 'https://huggingface.co/ZhengPeng7/BiRefNet' },
  { id: 'rembg', kind: 'tool', license: 'MIT', verdict: 'allowed', conditions: 'CPU matte runner and fallback.', sourceUrl: 'https://github.com/danielgatis/rembg' },
  { id: 'u2net', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Fallback matte weights of rembg.', sourceUrl: 'https://github.com/xuebinqin/U-2-Net' },
  { id: 'isnet-general-use', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Fallback matte weights of rembg (DIS).', sourceUrl: 'https://github.com/xuebinqin/DIS' },
  { id: 'dinov2-small', kind: 'model', license: 'Apache-2.0', verdict: 'allowed', conditions: 'Avatar likeness embeddings (ONNX export of the same weights).', sourceUrl: 'https://huggingface.co/facebook/dinov2-small' },
  { id: 'kenney-assets', kind: 'assets', license: 'CC0-1.0', verdict: 'allowed', conditions: '', sourceUrl: 'https://kenney.nl/support' },
  { id: 'lottiefiles-free', kind: 'assets', license: 'Lottie Simple License', verdict: 'conditional', conditions: 'Single animations only; never ship a scraped catalog.', sourceUrl: 'https://lottiefiles.com/page/license' },
  { id: 'ltx-2', kind: 'model', license: 'LTX-2 Community License', verdict: 'conditional', conditions: 'Paid licence from USD 10M annual revenue; off unless LTX_ENABLED=true.', sourceUrl: 'https://github.com/Lightricks/LTX-2' },
  { id: 'remotion', kind: 'renderer', license: 'Remotion License', verdict: 'blocked', conditions: 'Paid for companies of 4 or more people.', sourceUrl: 'https://www.remotion.dev/docs/license' },
  { id: 'hunyuan-video', kind: 'model', license: 'Tencent Hunyuan Community License', verdict: 'blocked', conditions: 'Not licensed in the EU, UK or South Korea.', sourceUrl: 'https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5' },
  { id: 'framepack', kind: 'model', license: 'Tencent Hunyuan Community License', verdict: 'blocked', conditions: 'Loads HunyuanVideo weights.', sourceUrl: 'https://github.com/lllyasviel/FramePack' },
  { id: 'open-sora-2', kind: 'model', license: 'Apache-2.0 + Tencent VAE + FLUX.1-dev', verdict: 'blocked', conditions: 'Pipeline loads a territory-restricted VAE and non-commercial FLUX.1-dev.', sourceUrl: 'https://github.com/hpcaitech/Open-Sora' },
  { id: 'stable-video-diffusion', kind: 'model', license: 'Stability AI Community License', verdict: 'blocked', conditions: 'Ends above USD 1M revenue.', sourceUrl: 'https://huggingface.co/stabilityai/stable-video-diffusion-img2vid-xt-1-1' },
  { id: 'cogvideox-5b', kind: 'model', license: 'CogVideoX License', verdict: 'blocked', conditions: 'Registration and 1M monthly visits cap.', sourceUrl: 'https://huggingface.co/zai-org/CogVideoX-5b' },
  { id: 'minimax-h3', kind: 'model', license: 'MiniMax custom', verdict: 'blocked', conditions: 'Excludes the US, EU, UK and South Korea.', sourceUrl: 'https://vdf.ai/blog/best-local-video-generation-models/' },
  { id: 'wav2lip', kind: 'model', license: 'Wav2Lip non-commercial', verdict: 'blocked', conditions: 'Commercial use prohibited.', sourceUrl: 'https://github.com/Rudrabha/Wav2Lip' },
  { id: 'insightface-models', kind: 'model', license: 'InsightFace non-commercial', verdict: 'blocked', conditions: 'Model weights are non-commercial.', sourceUrl: 'https://github.com/deepinsight/insightface' },
  { id: 'codeformer', kind: 'model', license: 'S-Lab License 1.0', verdict: 'blocked', conditions: 'Non-commercial.', sourceUrl: 'https://github.com/sczhou/CodeFormer' },
  { id: 'gimm-vfi', kind: 'model', license: 'S-Lab License 1.0', verdict: 'blocked', conditions: 'Non-commercial.', sourceUrl: 'https://github.com/GSeanCDAT/GIMM-VFI' },
  { id: 'wan2gp', kind: 'tool', license: 'WanGP Community License 2.0', verdict: 'blocked', conditions: 'Paid API or SaaS exposure needs a commercial licence.', sourceUrl: 'https://github.com/deepbeepmeep/Wan2GP' },
  { id: 'sonic', kind: 'model', license: 'CC BY-NC-SA 4.0', verdict: 'blocked', conditions: 'Non-commercial.', sourceUrl: 'https://github.com/jixiaozhong/Sonic' },
  { id: 'xtts-v2', kind: 'model', license: 'Coqui Public Model License', verdict: 'blocked', conditions: 'Non-commercial weights.', sourceUrl: 'https://huggingface.co/coqui/XTTS-v2' },
  { id: 'f5-tts', kind: 'model', license: 'CC-BY-NC-4.0 (weights)', verdict: 'blocked', conditions: 'MIT code, but the released weights are non-commercial.', sourceUrl: 'https://github.com/SWivid/F5-TTS' },
  { id: 'flux.1-kontext-dev', kind: 'model', license: 'FLUX.1 [dev] Non-Commercial License', verdict: 'blocked', conditions: 'Non-commercial weights.', sourceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-Kontext-dev' },
  { id: 'flux.1-dev', kind: 'model', license: 'FLUX.1 [dev] Non-Commercial License', verdict: 'blocked', conditions: 'Non-commercial weights.', sourceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-dev' },
  { id: 'bria-rmbg-2.0', kind: 'model', license: 'CC BY-NC 4.0 (bria-rmbg-2.0)', verdict: 'blocked', conditions: 'Non-commercial weights; commercial use needs a paid BRIA agreement.', sourceUrl: 'https://huggingface.co/briaai/RMBG-2.0' },
];

const byId = new Map(LICENSE_MANIFEST.map((component) => [component.id, component]));

export const licensedComponent = (id: string): LicensedComponent | null => byId.get(id) ?? null;

/** Conditional entries run only when the deployment opts in for them. */
export const isComponentUsable = (id: string, optIns: readonly string[] = []): boolean => {
  const component = byId.get(id);
  if (!component) return false;
  if (component.verdict === 'allowed') return true;
  return component.verdict === 'conditional' && optIns.includes(id);
};

export class BlockedComponentError extends Error {
  constructor(readonly componentId: string) {
    super(`${componentId} is not licensed for commercial use in this product.`);
    this.name = 'BlockedComponentError';
  }
}

/** Throws unless every id is usable; engines call it with what a job is about to load. */
export const assertComponentsUsable = (ids: readonly string[], optIns: readonly string[] = []): void => {
  const refused = ids.find((id) => !isComponentUsable(id, optIns));
  if (refused !== undefined) throw new BlockedComponentError(refused);
};
