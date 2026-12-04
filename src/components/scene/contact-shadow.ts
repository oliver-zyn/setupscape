import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  UniformsUtils,
  WebGLRenderTarget,
  type IUniform,
  type Scene,
  type WebGLRenderer,
} from "three";
import { HorizontalBlurShader } from "three/addons/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/addons/shaders/VerticalBlurShader.js";
import type { Vec3 } from "@/lib/scene/anchors";

export interface ContactShadowOptions {
  /** Centro do plano da sombra, no mundo. */
  position: Vec3;
  /** Largura (X) e profundidade (Z) do plano, em metros. */
  scale: readonly [number, number];
  /** Lado do alvo de desenho, em pixels. */
  resolution: number;
  /** Até que altura acima do plano as peças marcam sombra. */
  far: number;
  blur: number;
  opacity: number;
  color: string;
}

/** O que a sombra usa do renderer (os testes passam um falso). */
export type ContactShadowRenderer = Pick<
  WebGLRenderer,
  "autoClear" | "getRenderTarget" | "setRenderTarget" | "render"
>;

/** Passo do desfoque na textura, como no `ContactShadows` do drei. */
const BLUR_STEP = 1 / 256;
/** Segundo desfoque, mais fino, para a borda sair macia. */
const SMOOTH_BLUR = 0.4;

/**
 * Sombra de contato: desenha a profundidade do que está logo acima de um
 * plano, vista de baixo, borra e mostra no plano. É o `ContactShadows` do
 * drei em forma de classe, com três diferenças: só desenha quando alguém
 * chama `renderContactShadows` (a cena decide quando algo mudou), o plano do
 * desfoque fica no grupo da sombra (como no exemplo do three.js; solto, ele
 * fica atrás da câmera da sombra quando o plano está acima da origem) e
 * `dispose` libera os alvos de desenho, a geometria e os materiais (o do
 * drei não libera ao desmontar, e cada troca de qualidade vazaria memória da
 * GPU).
 */
export class ContactShadow {
  /** Vai para a cena: o plano com a sombra e a câmera que a desenha. */
  readonly object: Group;
  private readonly camera: OrthographicCamera;
  private readonly target: WebGLRenderTarget;
  private readonly blurTarget: WebGLRenderTarget;
  private readonly geometry: PlaneGeometry;
  private readonly planeMaterial: MeshBasicMaterial;
  private readonly depthMaterial: MeshDepthMaterial;
  private readonly horizontalBlur: ShaderMaterial;
  private readonly verticalBlur: ShaderMaterial;
  private readonly blurPlane: Mesh;
  private readonly blur: number;

  constructor({ position, scale, resolution, far, blur, opacity, color }: ContactShadowOptions) {
    const [width, depth] = scale;
    this.blur = blur;
    this.target = new WebGLRenderTarget(resolution, resolution);
    this.blurTarget = new WebGLRenderTarget(resolution, resolution);
    this.target.texture.generateMipmaps = false;
    this.blurTarget.texture.generateMipmaps = false;
    this.geometry = new PlaneGeometry(width, depth).rotateX(Math.PI / 2);
    this.depthMaterial = createShadowDepthMaterial(color);
    this.horizontalBlur = createBlurMaterial(HorizontalBlurShader);
    this.verticalBlur = createBlurMaterial(VerticalBlurShader);
    this.blurPlane = new Mesh(this.geometry);
    this.blurPlane.visible = false;
    this.planeMaterial = new MeshBasicMaterial({
      transparent: true,
      map: this.target.texture,
      opacity,
      depthWrite: false,
    });

    const plane = new Mesh(this.geometry, this.planeMaterial);
    plane.scale.set(1, -1, 1);
    plane.rotation.set(-Math.PI / 2, 0, 0);
    this.camera = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, far);
    this.object = new Group();
    this.object.position.set(...position);
    this.object.rotation.x = Math.PI / 2;
    this.object.add(plane, this.camera, this.blurPlane);
  }

  /** Desenha a profundidade com a cena já preparada e borra duas vezes. */
  draw(gl: ContactShadowRenderer, scene: Scene): void {
    scene.overrideMaterial = this.depthMaterial;
    gl.setRenderTarget(this.target);
    gl.render(scene, this.camera);
    this.blurShadow(gl, this.blur);
    this.blurShadow(gl, this.blur * SMOOTH_BLUR);
  }

  /**
   * Libera tudo o que foi para a GPU. Quem tira o grupo da cena é o React;
   * se a sombra for desenhada de novo, o three.js envia tudo outra vez.
   */
  dispose(): void {
    this.target.dispose();
    this.blurTarget.dispose();
    this.geometry.dispose();
    this.planeMaterial.dispose();
    this.depthMaterial.dispose();
    this.horizontalBlur.dispose();
    this.verticalBlur.dispose();
  }

  private blurShadow(gl: ContactShadowRenderer, amount: number): void {
    this.blurPlane.visible = true;
    this.blurPlane.material = this.horizontalBlur;
    setUniform(this.horizontalBlur, "tDiffuse", this.target.texture);
    setUniform(this.horizontalBlur, "h", amount * BLUR_STEP);
    gl.setRenderTarget(this.blurTarget);
    gl.render(this.blurPlane, this.camera);

    this.blurPlane.material = this.verticalBlur;
    setUniform(this.verticalBlur, "tDiffuse", this.blurTarget.texture);
    setUniform(this.verticalBlur, "v", amount * BLUR_STEP);
    gl.setRenderTarget(this.target);
    gl.render(this.blurPlane, this.camera);
    this.blurPlane.visible = false;
  }
}

/**
 * Desenha de novo as sombras a partir da cena de agora: esconde todas (uma
 * não marca na outra), tira o fundo, desenha cada uma e devolve o renderer e
 * a cena como estavam. O compositor deixa o renderer sem limpar sozinho; aqui
 * cada alvo é limpo antes.
 */
export function renderContactShadows(
  gl: ContactShadowRenderer,
  scene: Scene,
  shadows: readonly ContactShadow[],
): void {
  const previousTarget = gl.getRenderTarget();
  const previousAutoClear = gl.autoClear;
  const previousBackground = scene.background;
  const previousOverride = scene.overrideMaterial;
  for (const shadow of shadows) shadow.object.visible = false;
  try {
    gl.autoClear = true;
    scene.background = null;
    for (const shadow of shadows) shadow.draw(gl, scene);
  } finally {
    scene.overrideMaterial = previousOverride;
    scene.background = previousBackground;
    gl.setRenderTarget(previousTarget);
    gl.autoClear = previousAutoClear;
    for (const shadow of shadows) shadow.object.visible = true;
  }
}

/** Profundidade na cor da sombra, mais escura perto do plano. */
function createShadowDepthMaterial(color: string): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.depthTest = false;
  material.depthWrite = false;
  const shadowColor = new Color(color);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.ucolor = { value: shadowColor };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 ucolor;\nvoid main() {")
      .replace(
        "vec4( vec3( 1.0 - fragCoordZ ), opacity );",
        "vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );",
      );
  };
  return material;
}

/** Um shader de desfoque do three.js, com uniforms próprios para cada sombra. */
interface BlurShader {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, IUniform>;
}

function createBlurMaterial(shader: BlurShader): ShaderMaterial {
  const material = new ShaderMaterial({
    vertexShader: shader.vertexShader,
    fragmentShader: shader.fragmentShader,
    uniforms: UniformsUtils.clone(shader.uniforms),
  });
  material.depthTest = false;
  return material;
}

function setUniform(material: ShaderMaterial, name: string, value: unknown): void {
  const uniform = material.uniforms[name];
  if (!uniform) throw new Error(`O desfoque da sombra não tem o uniform ${name}.`);
  uniform.value = value;
}
