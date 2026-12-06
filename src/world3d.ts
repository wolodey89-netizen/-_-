import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import gsap from 'gsap';
import { createBudgetBoard, createInsuranceBoard, createLabBoard } from './worldTextures';

export type CameraPreset =
  | 'overview'
  | 'bridge'
  | 'bridge_close'
  | 'bridge_test'
  | 'road'
  | 'road_map'
  | 'road_close'
  | 'depot'
  | 'lab'
  | 'inspect'
  | 'finale'
  | 'geodesy'
  | 'geodesy_bridge'
  | 'machinery_yard'
  | 'machinery_work'
  | 'urban_map'
  | 'urban_street'
  | 'insurance_site'
  | 'insurance_claim';
export type BridgeStyle = 'beam' | 'arch' | 'cable';
export type RoadLayer = 'dirt' | 'sand' | 'gravel' | 'binder' | 'asphalt';
export type RoutePreviewId = 'none' | 'swamp' | 'hill' | 'valley';
export type BridgeTaskMode = 'planning' | 'assembly' | 'loadtest' | 'flood' | 'complete';
export type RoadMachineId = 'none' | 'grader' | 'paver' | 'roller';

export interface HotspotDef {
  id: string;
  label: string;
  position: [number, number, number];
  color: number;
  resolved?: boolean;
}

interface TrafficCar {
  mesh: THREE.Object3D;
  laneZ: number;
  dir: number;
  speed: number;
  x: number;
}

interface BurstEffect {
  group: THREE.Group;
  ring: THREE.Mesh;
  sparks: THREE.Mesh[];
  age: number;
  duration: number;
  active: boolean;
}

export interface EconomySceneOpts {
  visible?: boolean;
  budgetPct: number;
  status: 'healthy' | 'warning' | 'overrun';
  headline: string;
  subline: string;
  supplyLevel?: number; // 0..3
  invoiceAlert?: boolean;
  tarpsDeployed?: boolean;
}

export interface QualitySceneOpts {
  mode: 'hidden' | 'lab' | 'defects' | 'geodesy' | 'acceptance';
  temp?: number;
  mpa?: number;
  compaction?: number;
  labPassed?: boolean;
  defectsFixed?: boolean[];
  geodesyVerified?: boolean;
  sectorStatuses?: ('ok' | 'rework')[];
}

export interface GeodesySceneOpts {
  visible: boolean;
  tripodPlaced?: boolean;
  instrumentPlaced?: boolean;
  prismPlaced?: boolean;
  leveled?: boolean;
  aimTargetIdx?: number | null;
  measuredTargets?: boolean[];
  showElevations?: boolean;
  stakeoutCount?: number;
  stakeoutMode?: 'road' | 'bridge';
  errorStationIdx?: number | null;
  errorFixed?: boolean;
}

export interface MachinerySceneOpts {
  visible: boolean;
  activeMachine?: 'none' | 'excavator' | 'roller' | 'paver' | 'truck' | 'grader';
  checkStates?: boolean[];
  driveX?: number;
  driveZ?: number;
  toolActive?: boolean;
  passesDone?: number;
  malfunction?: boolean;
  repaired?: boolean;
}

export interface UrbanSceneOpts {
  visible: boolean;
  routeMode?: 'none' | 'direct' | 'transit' | 'bypass';
  showSidewalks?: boolean;
  showBikeLane?: boolean;
  showBusLane?: boolean;
  showCrosswalk?: boolean;
  showTrafficLights?: boolean;
  showBusStop?: boolean;
  showSigns?: boolean;
  signalPhase?: 'ns_green' | 'ew_green' | 'ped_all';
  simRunning?: boolean;
}

export interface InsuranceSceneOpts {
  visible: boolean;
  zoneStates?: ('risk' | 'assessed' | 'insured')[];
  incidentActive?: boolean;
  incidentResolved?: boolean;
  coveragePct?: number;
  status?: 'uninsured' | 'claim' | 'protected';
  headline?: string;
  subline?: string;
}

export class World3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private loader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();

  // Textures
  private grassTex!: THREE.Texture;
  private asphaltTex!: THREE.Texture;
  private concreteTex!: THREE.Texture;

  // River & Terrain
  private riverMesh!: THREE.Mesh;
  private floodWaterOffset = 0;

  // Bridge Groups
  private bridgeGroup = new THREE.Group();
  private bridgePrepGroup = new THREE.Group();
  private bridgeBlueprintGroup = new THREE.Group();
  private bridgePiersGroup = new THREE.Group();
  private bridgeCustomPiersGroup = new THREE.Group();
  private bridgeCapsGroup = new THREE.Group();
  private bridgeDeckGroup = new THREE.Group();
  private bridgeSpanBaysGroup = new THREE.Group();
  private bridgeSpanBayMeshes: THREE.Group[] = [];
  private bridgeRailingsGroup = new THREE.Group();
  private bridgeStyleGroup = new THREE.Group();
  private bridgeTrussGroup = new THREE.Group();
  private bridgeLoadTestGroup = new THREE.Group();
  private bridgeWeakSpotsGroup = new THREE.Group();
  private bridgeWeakSpotVisuals: Map<string, { bad: THREE.Object3D; fixed: THREE.Object3D }> = new Map();
  private bridgeSpanStatusMeshes: THREE.Mesh[] = [];
  private bridgeTestTrucks: THREE.Object3D[] = [];
  private bridgeScanBeam: THREE.Mesh | null = null;
  private bridgeTestingActive = false;
  private bridgeDeflectionAmp = 0.04;
  private bridgeMode: BridgeTaskMode = 'complete';
  private bridgeAssemblyStage = 4;
  private floodGroups: THREE.Group[] = [];

  // Staged Road Construction Groups
  private roadSubgradeGroup = new THREE.Group();
  private roadSandGroup = new THREE.Group();
  private roadGravelGroup = new THREE.Group();
  private roadBinderGroup = new THREE.Group();
  private roadAsphaltGroup = new THREE.Group();
  private roadShouldersGroup = new THREE.Group();
  private roadSurveyGroup = new THREE.Group();
  private roadEarthMoundsGroup = new THREE.Group();
  private roadDefectsGroup = new THREE.Group();
  private roadDefectVisuals: { bad: THREE.Object3D; fixed: THREE.Object3D }[] = [];
  private customRouteGroup = new THREE.Group();
  private earthCutMound: THREE.Mesh | null = null;
  private earthFillMound: THREE.Mesh | null = null;
  private eastAsphaltMesh!: THREE.Mesh;
  private westAsphaltMesh!: THREE.Mesh;
  private eastAsphaltMat!: THREE.MeshStandardMaterial;
  private westAsphaltMat!: THREE.MeshStandardMaterial;

  private roadMarkingsGroup = new THREE.Group();
  private roadSignsGroup = new THREE.Group();
  private roadGuardrailsGroup = new THREE.Group();
  private roadLightsGroup = new THREE.Group();
  private routePreviews: Record<Exclude<RoutePreviewId, 'none'>, THREE.Group> = {
    swamp: new THREE.Group(),
    hill: new THREE.Group(),
    valley: new THREE.Group(),
  };

  private roadStage = 6; // 0..6
  private roadHasBinder = true;
  private roadPaverProgress = 0; // 0..1 during stage 4
  private roadCutPct = 50;
  private roadAssignedMachines: string[] = [];
  private roadCompacted = true;
  private activeRoadMachine: RoadMachineId = 'none';
  private activeRoadMachineProgress = 0;
  private graderGroup = new THREE.Group();

  // Construction HQ (Economist branch)
  private hqGroup = new THREE.Group();
  private hqBoard = createBudgetBoard();
  private hqBeaconMat!: THREE.MeshStandardMaterial;
  private hqSupplyCrates: THREE.Object3D[] = [];
  private hqInvoiceFlagMat!: THREE.MeshStandardMaterial;
  private hqTarpsGroup = new THREE.Group();
  private economyStatus: 'healthy' | 'warning' | 'overrun' = 'healthy';
  private siteActivityScale = 1.0;

  // Quality Lab & Inspection (Quality branch)
  private qualityGroup = new THREE.Group();
  private qualityLabGroup = new THREE.Group();
  private qualityDefectsGroup = new THREE.Group();
  private qualityGeodesyGroup = new THREE.Group();
  private qualityAcceptanceGroup = new THREE.Group();
  private labBoard = createLabBoard();
  private labPressPiston: THREE.Mesh | null = null;
  private labTempProbeMat!: THREE.MeshStandardMaterial;
  private qualityDefectVisuals: { bad: THREE.Object3D; fixed: THREE.Object3D }[] = [];
  private qualityLaserBeam: THREE.Mesh | null = null;
  private qualityGeodesyMarkers: THREE.Mesh[] = [];
  private qualitySectorFrames: THREE.Mesh[] = [];
  private qualityMode: QualitySceneOpts['mode'] = 'hidden';

  // Geodesy Survey Site (21.02.20)
  private geodesyGroup = new THREE.Group();
  private geodesyTripodGroup = new THREE.Group();
  private geodesyStationHead: THREE.Group | null = null;
  private geodesyLaserBeam: THREE.Mesh | null = null;
  private geodesyPrisms: THREE.Group[] = [];
  private geodesyElevPoles: THREE.Mesh[] = [];
  private geodesyStakesRoad: THREE.Group[] = [];
  private geodesyStakesBridge: THREE.Group[] = [];
  private geodesyCordRoad: THREE.Mesh | null = null;
  private geodesyCordBridge: THREE.Mesh | null = null;
  private geodesyErrorRing: THREE.Mesh | null = null;
  private geodesyVisible = false;
  private geodesyLeveled = false;

  // Machinery Yard & Virtual Operation (23.02.04)
  private machineryGroup = new THREE.Group();
  private machineryCheckRings: THREE.Mesh[] = [];
  private machineryAlarmBeaconMat!: THREE.MeshStandardMaterial;
  private machineryPassStrip: THREE.Mesh | null = null;
  private machineryVisible = false;
  private machineryOpts: MachinerySceneOpts = { visible: false };

  // Urban Transport Infrastructure (08.02.12)
  private urbanGroup = new THREE.Group();
  private urbanSidewalkGroup = new THREE.Group();
  private urbanBikeLaneGroup = new THREE.Group();
  private urbanBusLaneGroup = new THREE.Group();
  private urbanCrosswalkGroup = new THREE.Group();
  private urbanTrafficLightsGroup = new THREE.Group();
  private urbanBusStopGroup = new THREE.Group();
  private urbanSignsGroup = new THREE.Group();
  private urbanRouteGroup = new THREE.Group();
  private urbanSignalBulbs: { nsRed: THREE.MeshStandardMaterial; nsGreen: THREE.MeshStandardMaterial; ewRed: THREE.MeshStandardMaterial; ewGreen: THREE.MeshStandardMaterial }[] = [];
  private urbanSignalPhase: 'ns_green' | 'ew_green' | 'ped_all' = 'ew_green';
  private urbanSimRunning = false;
  private urbanVisible = false;

  // Project Risk & Insurance Office/Site (38.02.02)
  private insuranceGroup = new THREE.Group();
  private insuranceBoard = createInsuranceBoard();
  private insuranceZoneDomes: THREE.Mesh[] = [];
  private insuranceIncidentMarker: THREE.Group | null = null;
  private insuranceVisible = false;

  // Animated Entities
  private craneJibPivot: THREE.Object3D | null = null;
  private craneRigGroup = new THREE.Group();
  private craneCableMesh: THREE.Mesh | null = null;
  private craneHookGroup = new THREE.Group();
  private cranePayloadMesh: THREE.Mesh | null = null;
  private craneManual = false;
  private craneTargetAngle = 0;
  private craneTargetTrolley = 6.5;
  private craneTargetHookDrop = 2.6;

  private excavatorObj: THREE.Object3D | null = null;
  private dumpTruckObj: THREE.Object3D | null = null;
  private rollerObj: THREE.Object3D | null = null;
  private paverObj: THREE.Object3D | null = null;
  private labVanObj: THREE.Object3D | null = null;
  private workers: THREE.Object3D[] = [];
  private trafficCars: TrafficCar[] = [];
  private trafficEnabled = true;

  // Weather, Steam, VFX Bursts & Celebration
  private rainPoints: THREE.Points | null = null;
  private rainActive = false;
  private confettiPoints: THREE.Points | null = null;
  private confettiActive = false;
  private workParticles: THREE.Points | null = null;
  private workParticlesActive = false;
  private burstPool: BurstEffect[] = [];

  // Interactive 3D Hotspots
  private hotspotGroup = new THREE.Group();
  private hotspotMeshes: Map<string, { group: THREE.Group; ring: THREE.Mesh; hitMesh: THREE.Mesh; def: HotspotDef }> =
    new Map();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private onHotspotClick: ((id: string) => void) | null = null;

  private elapsed = 0;
  private autoOrbit = true;
  private simplifiedMode = false;
  private contextLost = false;
  private resizeHandler: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private lastPreset: CameraPreset = 'overview';
  private pointerDownPos: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd4f5);
    this.scene.fog = new THREE.FogExp2(0xb8e0f7, 0.0068);

    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / Math.max(window.innerHeight, 1), 0.5, 240);
    this.camera.position.set(24, 21, 28);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 74;
    this.controls.target.set(0, 1.2, 0);

    // Warm golden-morning Rostov daylight + cool sky rim fill
    this.hemiLight = new THREE.HemisphereLight(0xdff2ff, 0x6b8c4e, 1.55);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.75);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -34;
    this.sunLight.shadow.camera.right = 34;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 0.65);
    this.fillLight.position.set(-22, 16, -20);
    this.scene.add(this.fillLight);

    this.loadTextures();
    this.buildTerrainAndRiver();
    this.buildConstructionHQ();
    this.buildHighwayBase();
    this.buildBridgeSystem();
    this.buildQualitySystems();
    this.buildGeodesySystem();
    this.buildMachinerySystem();
    this.buildUrbanSystem();
    this.buildInsuranceSystem();
    this.buildRoutePreviews();
    this.buildWeatherAndConfetti();
    this.buildBurstPool();
    this.scene.add(this.customRouteGroup);
    this.scene.add(this.hotspotGroup);

    this.loadGlbAssets();

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('orientationchange', this.resizeHandler);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.resizeHandler);
    }
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    this.handleResize();
    this.applyPresetImmediate('overview');

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.handleResize();
    });

    canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    canvas.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    canvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
  }

  private loadTextures(): void {
    const setupTile = (path: string, rx: number, ry: number) => {
      const t = this.texLoader.load(path);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      return t;
    };
    this.grassTex = setupTile('assets/textures/grass_steppe.png', 10, 10);
    this.asphaltTex = setupTile('assets/textures/asphalt.png', 14, 2);
    this.concreteTex = setupTile('assets/textures/concrete.png', 4, 2);
  }

  private buildTerrainAndRiver(): void {
    // Sculpted diorama ground plane with river valley along X=0
    const geo = new THREE.PlaneGeometry(92, 68, 72, 54);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const riverCenter = Math.sin(z * 0.085) * 2.2;
      const distRiver = Math.abs(x - riverCenter);

      let y = 0;
      if (distRiver < 8.5) {
        const t = distRiver / 8.5;
        y = -2.2 * Math.cos(t * Math.PI * 0.5);
      } else {
        const roadFlat = THREE.MathUtils.smoothstep(Math.abs(z), 4.0, 12.5);
        const labDist = Math.hypot(x + 15.5, z + 8.2);
        const labFlat = THREE.MathUtils.smoothstep(labDist, 4.5, 8.5);
        const hill1 = Math.sin(x * 0.11 + 0.6) * Math.cos(z * 0.12) * 3.4;
        const hill2 = Math.cos(x * 0.07 - z * 0.09) * 2.1;
        y = Math.max(0, (hill1 + hill2 + 1.4) * roadFlat * labFlat);
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.grassTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Diorama earthen skirt base
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x6c5843, roughness: 0.92 });
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(92, 3.6, 68), baseMat);
    skirt.position.set(0, -3.7, 0);
    this.scene.add(skirt);

    // Shimmering Don-inspired River
    const riverGeo = new THREE.PlaneGeometry(18, 68, 16, 48);
    riverGeo.rotateX(-Math.PI / 2);
    const rPos = riverGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const z = rPos.getZ(i);
      rPos.setX(i, rPos.getX(i) + Math.sin(z * 0.085) * 2.2);
    }
    riverGeo.computeVertexNormals();

    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x1d88c4,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92,
    });
    this.riverMesh = new THREE.Mesh(riverGeo, riverMat);
    this.riverMesh.position.y = -0.68;
    this.riverMesh.receiveShadow = true;
    this.scene.add(this.riverMesh);

    // Swamp patch (south-east of river, for Road Builder route obstacle visualization)
    const swampMat = new THREE.MeshStandardMaterial({ color: 0x4b6b43, roughness: 0.45, metalness: 0.1 });
    const swamp = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.14, 18), swampMat);
    swamp.position.set(16, 0.08, 11.5);
    swamp.scale.set(1.3, 1, 0.85);
    swamp.receiveShadow = true;
    this.scene.add(swamp);
  }

  private buildConstructionHQ(): void {
    // West supply pad & Open-Front Construction HQ Pavilion (for Economist & overview)
    const padMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, roughness: 0.85 });
    const depotPad = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.24, 8.6), padMat);
    depotPad.position.set(-15.6, 0.12, 10.2);
    depotPad.receiveShadow = true;
    this.scene.add(depotPad);

    // Stacked steel beams on west edge of pad
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.65 });
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 0.28), steelMat);
      beam.position.set(-19.0, 0.36, 7.6 + i * 0.44);
      beam.castShadow = true;
      this.scene.add(beam);
    }

    this.hqGroup.position.set(-14.2, 0.24, 11.4);

    // Pavilion floor & back/right walls (open toward camera [-X, +Z])
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.45, metalness: 0.2 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.4 });
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.15,
      metalness: 0.2,
      transparent: true,
      opacity: 0.45,
    });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 3.8), floorMat);
    floor.position.y = 0.07;
    floor.receiveShadow = true;
    this.hqGroup.add(floor);

    // Back wall (-Z) & Right wall (+X) so interior desk, blueprints & PC are clearly visible from camera
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.35, 0.18), wallMat);
    backWall.position.set(0, 1.25, -1.8);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.hqGroup.add(backWall);

    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 3.8), wallMat);
    sideWall.position.set(2.5, 1.25, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    this.hqGroup.add(sideWall);

    // Corner support pillars & glass window pane
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.2), steelMat);
    pillar.position.set(-2.5, 1.25, 1.8);
    pillar.castShadow = true;
    this.hqGroup.add(pillar);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 0.06), glassMat);
    frontGlass.position.set(1.3, 1.4, 1.8);
    this.hqGroup.add(frontGlass);

    // Partial overhanging roof + Gold Trim over back wall so desk, blueprints & PC remain clearly visible from above!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.9), roofMat);
    roof.position.set(0, 2.52, -1.05);
    roof.castShadow = true;
    this.hqGroup.add(roof);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(5.72, 0.1, 2.02), goldMat);
    roofTrim.position.set(0, 2.42, -1.05);
    this.hqGroup.add(roofTrim);

    // Dispatch Desk (диспетчерский стол) positioned cleanly in open front bay
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.45), deskMat);
    deskTop.position.set(-0.35, 0.88, 0.45);
    deskTop.castShadow = true;
    this.hqGroup.add(deskTop);
    for (const [lx, lz] of [
      [-1.6, -0.15],
      [0.9, -0.15],
      [-1.6, 1.05],
      [0.9, 1.05],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), steelMat);
      leg.position.set(lx, 0.44, lz);
      this.hqGroup.add(leg);
    }

    // Blueprints & Rolled Drawings (чертежи и документация)
    const blueprintMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
    const blueprint = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.88), blueprintMat);
    blueprint.position.set(-0.9, 0.96, 0.52);
    blueprint.rotation.y = 0.14;
    this.hqGroup.add(blueprint);

    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.82, 10), paperMat);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(-0.85, 1.02, 1.02);
    this.hqGroup.add(roll);

    // Stacked Invoices / Folders (накладные)
    const folderColors = [0xfbbf24, 0xf8fafc, 0x38bdf8];
    for (let i = 0; i < 3; i++) {
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.06, 0.38),
        new THREE.MeshStandardMaterial({ color: folderColors[i], roughness: 0.55 })
      );
      folder.position.set(0.35, 0.96 + i * 0.06, 0.72);
      folder.rotation.y = -0.18 + i * 0.08;
      this.hqGroup.add(folder);
    }

    // Desktop Computer Monitor (компьютер с бюджетом проекта)
    const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.58, 0.09), steelMat);
    monitorFrame.position.set(0.55, 1.28, 0.12);
    monitorFrame.rotation.y = -0.4;
    this.hqGroup.add(monitorFrame);

    const monitorScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.48),
      new THREE.MeshBasicMaterial({ map: this.hqBoard.texture })
    );
    monitorScreen.position.set(0.53, 1.28, 0.18);
    monitorScreen.rotation.y = -0.4;
    this.hqGroup.add(monitorScreen);

    // Large Roof/Facade Budget Display Board clearly readable from isometric view
    const boardHousing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.85, 0.2), roofMat);
    boardHousing.position.set(-0.2, 3.62, -0.2);
    boardHousing.rotation.y = -0.42;
    boardHousing.castShadow = true;
    this.hqGroup.add(boardHousing);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.68),
      new THREE.MeshBasicMaterial({ map: this.hqBoard.texture })
    );
    boardFace.position.set(-0.2, 3.62, -0.2);
    boardFace.rotation.y = -0.42;
    boardFace.translateZ(0.11);
    this.hqGroup.add(boardFace);

    // Warning Beacon on HQ Roof
    this.hqBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 12), this.hqBeaconMat);
    beacon.position.set(-2.3, 2.78, -0.35);
    this.hqGroup.add(beacon);

    // Invoice Alert Stand at HQ entrance
    const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), steelMat);
    standPole.position.set(-3.1, 0.55, 1.2);
    this.hqGroup.add(standPole);
    this.hqInvoiceFlagMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.4,
    });
    const invoicePlate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.08), this.hqInvoiceFlagMat);
    invoicePlate.position.set(-3.1, 1.15, 1.2);
    this.hqGroup.add(invoicePlate);

    // Incoming Supply Material Pallets (crates, cement sacks, drums)
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.75 });
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.3 });
    const cratePositions: [number, number, number][] = [
      [-4.2, 0.42, -1.5],
      [-4.2, 0.42, -0.2],
      [-5.4, 0.42, -0.8],
    ];
    for (let i = 0; i < cratePositions.length; i++) {
      const g = new THREE.Group();
      const [cx, cy, cz] = cratePositions[i];
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 0.9), crateMat);
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.68, 10), drumMat);
      drum.position.set(0.32, 0.7, 0);
      drum.castShadow = true;
      g.add(drum);
      g.position.set(cx, cy, cz);
      this.hqGroup.add(g);
      this.hqSupplyCrates.push(g);
    }

    // Protective Tarps (shown when crisis reserve is deployed in economyTask4)
    const tarpMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5, side: THREE.DoubleSide });
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 2.6), tarpMat);
    tarp.position.set(-4.6, 1.15, -0.8);
    tarp.rotation.z = 0.08;
    this.hqTarpsGroup.add(tarp);
    this.hqTarpsGroup.visible = false;
    this.hqGroup.add(this.hqTarpsGroup);

    this.scene.add(this.hqGroup);
  }

  private buildHighwayBase(): void {
    // 1. Subgrade (Earthworks base)
    const subgradeMat = new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.95 });
    for (const xc of [-23.5, 23.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(29, 0.14, 6.4), subgradeMat);
      m.position.set(xc, 0.07, 0);
      m.receiveShadow = true;
      this.roadSubgradeGroup.add(m);
    }
    this.scene.add(this.roadSubgradeGroup);

    // Dynamic Cut & Fill Earth Mounds (visible during Earthworks Stage 1)
    const moundMat = new THREE.MeshStandardMaterial({ color: 0x8b623f, roughness: 0.95 });
    this.earthCutMound = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.5, 10), moundMat);
    this.earthCutMound.position.set(16.0, 0.75, -5.0);
    this.earthCutMound.castShadow = true;
    this.earthFillMound = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.6, 0.85, 10), moundMat);
    this.earthFillMound.position.set(22.0, 0.42, 4.8);
    this.earthFillMound.castShadow = true;
    this.roadEarthMoundsGroup.add(this.earthCutMound, this.earthFillMound);
    this.roadEarthMoundsGroup.visible = false;
    this.scene.add(this.roadEarthMoundsGroup);

    // Survey Stakes & Tripod (visible during Route Selection Stage 0)
    const stakeWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const stakeRed = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4, emissive: 0x7f1d1d, emissiveIntensity: 0.35 });
    for (let sx = 10; sx <= 28; sx += 4.5) {
      for (const sz of [-2.8, 2.8]) {
        const sg = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.15, 8), stakeWhite);
        pole.position.y = 0.58;
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.32, 8), stakeRed);
        tip.position.y = 1.05;
        sg.add(pole, tip);
        sg.position.set(sx, 0.05, sz);
        this.roadSurveyGroup.add(sg);
      }
    }
    // Surveyor Theodolite Tripod
    const tripodMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
    const tripod = new THREE.Group();
    for (let a = 0; a < 3; a++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 1.4, 6), tripodMat);
      const ang = (a / 3) * Math.PI * 2;
      leg.position.set(Math.cos(ang) * 0.28, 0.65, Math.sin(ang) * 0.28);
      leg.rotation.z = Math.cos(ang) * 0.24;
      leg.rotation.x = -Math.sin(ang) * 0.24;
      tripod.add(leg);
    }
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.24), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }));
    scope.position.y = 1.42;
    tripod.add(scope);
    tripod.position.set(12.2, 0.1, 3.6);
    this.roadSurveyGroup.add(tripod);
    this.roadSurveyGroup.visible = false;
    this.scene.add(this.roadSurveyGroup);

    // 2. Lower Base Layer (Sand Drainage)
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd8b46e, roughness: 0.92 });
    for (const xc of [-23.5, 23.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(29, 0.11, 5.9), sandMat);
      m.position.set(xc, 0.18, 0);
      m.receiveShadow = true;
      this.roadSandGroup.add(m);
    }
    this.scene.add(this.roadSandGroup);

    // 3. Upper Base Layer (Crushed Stone / Gravel)
    const gravelMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex,
      color: 0x9ca3af,
      roughness: 0.88,
    });
    for (const xc of [-23.5, 23.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(29, 0.11, 5.55), gravelMat);
      m.position.set(xc, 0.26, 0);
      m.receiveShadow = true;
      this.roadGravelGroup.add(m);
    }
    this.scene.add(this.roadGravelGroup);

    // 3b. Lower Binder Asphalt Layer (visible in 5-layer road cross-section)
    const binderMat = new THREE.MeshStandardMaterial({
      color: 0x3f4652,
      roughness: 0.9,
      metalness: 0.04,
    });
    for (const xc of [-23.5, 23.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(29, 0.09, 5.32), binderMat);
      m.position.set(xc, 0.31, 0);
      m.receiveShadow = true;
      this.roadBinderGroup.add(m);
    }
    this.scene.add(this.roadBinderGroup);

    // 4. Asphalt Surface (West + East dynamic paving ribbon)
    this.westAsphaltMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.westAsphaltMesh = new THREE.Mesh(new THREE.BoxGeometry(29, 0.14, 5.2), this.westAsphaltMat);
    this.westAsphaltMesh.position.set(-23.5, 0.36, 0);
    this.westAsphaltMesh.receiveShadow = true;
    this.westAsphaltMesh.castShadow = true;

    this.eastAsphaltMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.78,
      metalness: 0.05,
    });
    // Use unit width=1 scaled along X so dynamic paving from x=9.0 outward is crystal clean!
    this.eastAsphaltMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.14, 5.2), this.eastAsphaltMat);
    this.eastAsphaltMesh.scale.x = 29;
    this.eastAsphaltMesh.position.set(23.5, 0.36, 0);
    this.eastAsphaltMesh.receiveShadow = true;
    this.eastAsphaltMesh.castShadow = true;

    this.roadAsphaltGroup.add(this.westAsphaltMesh, this.eastAsphaltMesh);
    this.scene.add(this.roadAsphaltGroup);

    // Road Shoulders (finished edges)
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0xb9a88e, roughness: 0.92 });
    for (const xc of [-23.5, 23.5]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(29, 0.16, 6.45), shoulderMat);
      sh.position.set(xc, 0.13, 0);
      sh.receiveShadow = true;
      this.roadShouldersGroup.add(sh);
    }
    this.scene.add(this.roadShouldersGroup);

    // Grader unit (yellow motor-grader silhouette for Road Task 3)
    const graderBodyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.25 });
    const graderDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const gChassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.05), graderBodyMat);
    gChassis.position.y = 0.62;
    gChassis.castShadow = true;
    const gCab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), graderBodyMat);
    gCab.position.set(-0.55, 1.25, 0);
    gCab.castShadow = true;
    const gBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 2.2), graderDarkMat);
    gBlade.position.set(0.35, 0.26, 0);
    gBlade.rotation.y = 0.32;
    for (const [wx, wz] of [[-0.95, -0.55], [-0.95, 0.55], [0.95, -0.52], [0.95, 0.52]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12), graderDarkMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.32, wz);
      this.graderGroup.add(wheel);
    }
    this.graderGroup.add(gChassis, gCab, gBlade);
    this.graderGroup.position.set(14.5, 0.15, 0);
    this.graderGroup.visible = false;
    this.scene.add(this.graderGroup);

    // Road Section Defects (Road Task 4: thin layer, asphalt wave, blocked ditch)
    const badRedMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xef4444, emissiveIntensity: 0.65, roughness: 0.5 });
    const okGreenMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45, roughness: 0.5 });
    const roadDefectPositions: [number, number, number][] = [
      [13.2, 0.36, 2.65],
      [18.6, 0.46, 0.2],
      [24.2, 0.34, -2.85],
    ];
    roadDefectPositions.forEach(([dx, dy, dz]) => {
      const g = new THREE.Group();
      g.position.set(dx, dy, dz);
      const bad = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 1.0), badRedMat);
      const fixed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.0), okGreenMat);
      fixed.visible = false;
      g.add(bad, fixed);
      this.roadDefectsGroup.add(g);
      this.roadDefectVisuals.push({ bad, fixed });
    });
    this.roadDefectsGroup.visible = false;
    this.scene.add(this.roadDefectsGroup);

    // Road Markings
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 });
    for (let x = -36; x <= 36; x += 2.6) {
      if (Math.abs(x) < 8.6) continue;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.16), yellowMat);
      dash.position.set(x, 0.43, 0);
      this.roadMarkingsGroup.add(dash);
    }
    for (const z of [-2.2, 2.2]) {
      for (const xc of [-23.5, 23.5]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.04, 0.12), whiteMat);
        edge.position.set(xc, 0.43, z);
        this.roadMarkingsGroup.add(edge);
      }
    }
    this.scene.add(this.roadMarkingsGroup);

    // Road Signs
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.4 });
    const signBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 });
    const signWarn = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    for (const [sx, sz, warn] of [
      [-12, 3.3, false],
      [-22, -3.3, true],
      [12, -3.3, false],
      [22, 3.3, true],
    ] as [number, number, boolean][]) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), poleMat);
      pole.position.y = 1.1;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.72), warn ? signWarn : signBlue);
      plate.position.y = 2.05;
      g.add(pole, plate);
      g.position.set(sx, 0.2, sz);
      this.roadSignsGroup.add(g);
    }
    this.scene.add(this.roadSignsGroup);

    // Guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.4 });
    for (const z of [-2.95, 2.95]) {
      for (const xc of [-16, 16]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.22, 0.12), railMat);
        rail.position.set(xc, 0.72, z);
        rail.castShadow = true;
        this.roadGuardrailsGroup.add(rail);
      }
    }
    this.scene.add(this.roadGuardrailsGroup);

    // Highway Streetlights
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffd573,
      emissiveIntensity: 0.7,
    });
    for (const lx of [-28, -18, -11, 11, 18, 28]) {
      const lg = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), poleMat);
      mast.position.y = 1.8;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), poleMat);
      arm.position.set(0, 3.55, -0.45);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.42), lampMat);
      bulb.position.set(0, 3.48, -0.85);
      lg.add(mast, arm, bulb);
      lg.position.set(lx, 0.2, 3.2);
      this.roadLightsGroup.add(lg);
    }
    this.scene.add(this.roadLightsGroup);
  }

  private buildBridgeSystem(): void {
    this.scene.add(this.bridgeGroup);
    this.bridgeGroup.add(
      this.bridgePrepGroup,
      this.bridgeBlueprintGroup,
      this.bridgePiersGroup,
      this.bridgeCustomPiersGroup,
      this.bridgeCapsGroup,
      this.bridgeDeckGroup,
      this.bridgeSpanBaysGroup,
      this.bridgeRailingsGroup,
      this.bridgeStyleGroup,
      this.bridgeTrussGroup,
      this.bridgeLoadTestGroup,
      this.bridgeWeakSpotsGroup
    );
    this.bridgeCustomPiersGroup.visible = false;
    this.bridgeSpanBaysGroup.visible = false;
    this.bridgeWeakSpotsGroup.visible = false;

    // 0. Site Preparation Props (cofferdams + riverbank pads + cones)
    const padMat = new THREE.MeshStandardMaterial({ color: 0xa18868, roughness: 0.92 });
    const cofferMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.4 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const bankPad = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 6.4), padMat);
      bankPad.position.set(side * 10.6, 0.12, 0);
      bankPad.receiveShadow = true;
      this.bridgePrepGroup.add(bankPad);
      for (const cz of [-2.4, 2.4]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 8), coneMat);
        cone.position.set(side * 9.5, 0.5, cz);
        this.bridgePrepGroup.add(cone);
      }
    }
    for (const cx of [-3.2, 3.2]) {
      for (const cz of [-1.8, 1.8]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.45, 14, 1, true), cofferMat);
        ring.position.set(cx, -0.5, cz);
        this.bridgePrepGroup.add(ring);
      }
    }
    this.bridgePrepGroup.visible = false;

    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex,
      roughness: 0.72,
      metalness: 0.05,
    });
    const pierMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });

    // 1. Bridge Piers (4 pairs across river) + abutments
    for (const px of [-8.2, -3.2, 3.2, 8.2]) {
      for (const pz of [-1.8, 1.8]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 3.4, 12), pierMat);
        pier.position.set(px, -0.45, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        this.bridgePiersGroup.add(pier);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 5.4), concreteMat);
      cap.position.set(px, 1.35, 0);
      cap.castShadow = true;
      cap.receiveShadow = true;
      this.bridgeCapsGroup.add(cap);
    }
    for (const side of [-1, 1]) {
      const abutment = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 5.8), concreteMat);
      abutment.position.set(side * 9.25, 0.9, 0);
      abutment.castShadow = true;
      abutment.receiveShadow = true;
      this.bridgePiersGroup.add(abutment);
    }

    // 3. Bridge Deck & Asphalt surface + Approach ramps
    const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.52, 5.5), concreteMat);
    deckSlab.position.set(0, 1.78, 0);
    deckSlab.castShadow = true;
    deckSlab.receiveShadow = true;
    this.bridgeDeckGroup.add(deckSlab);

    const bridgeAsphalt = new THREE.Mesh(
      new THREE.BoxGeometry(18.6, 0.1, 4.8),
      new THREE.MeshStandardMaterial({ map: this.asphaltTex, roughness: 0.8 })
    );
    bridgeAsphalt.position.set(0, 2.08, 0);
    bridgeAsphalt.receiveShadow = true;
    this.bridgeDeckGroup.add(bridgeAsphalt);

    for (const side of [-1, 1]) {
      const ramp = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.34, 5.2),
        new THREE.MeshStandardMaterial({ map: this.asphaltTex, roughness: 0.82 })
      );
      ramp.position.set(side * 11.85, 1.22, 0);
      ramp.rotation.z = side * -0.305;
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      this.bridgeDeckGroup.add(ramp);
    }

    // 3b. Modular 3 Span Bays (for Crane Hoist Task 3)
    const baySpecs: [number, number][] = [
      [-6.1, 5.6],
      [0, 6.2],
      [6.1, 5.6],
    ];
    for (const [bx, bw] of baySpecs) {
      const bg = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.5, 5.4), concreteMat);
      slab.position.set(bx, 1.78, 0);
      slab.castShadow = true;
      const girderL = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.38, 0.35), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.35 }));
      girderL.position.set(bx, 1.48, -2.2);
      const girderR = girderL.clone();
      girderR.position.z = 2.2;
      bg.add(slab, girderL, girderR);
      bg.visible = false;
      this.bridgeSpanBaysGroup.add(bg);
      this.bridgeSpanBayMeshes.push(bg);
    }

    // 4. Bridge Railings & Markings
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
    for (const rz of [-2.58, 2.58]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.14, 0.14), railMat);
      bar.position.set(0, 2.75, rz);
      this.bridgeRailingsGroup.add(bar);
      for (let rx = -8.8; rx <= 8.8; rx += 2.2) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), railMat);
        post.position.set(rx, 2.4, rz);
        this.bridgeRailingsGroup.add(post);
      }
    }
    for (let x = -7.5; x <= 7.5; x += 2.5) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.16), yellowMat);
      dash.position.set(x, 2.15, 0);
      this.bridgeRailingsGroup.add(dash);
    }

    // 5. Bridge Load Test Visualization (3 span stress indicator beams + scan wave)
    const spanXs = [-5.7, 0, 5.7];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 5.75), mat);
      bar.position.set(spanXs[i], 1.72, 0);
      this.bridgeLoadTestGroup.add(bar);
      this.bridgeSpanStatusMeshes.push(bar);
    }
    this.bridgeScanBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.4, 5.9),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55 })
    );
    this.bridgeScanBeam.position.set(-8, 2.6, 0);
    this.bridgeScanBeam.visible = false;
    this.bridgeLoadTestGroup.add(this.bridgeScanBeam);
    this.bridgeLoadTestGroup.visible = false;

    // 6. Bridge Weak Spots & Reinforcement Visuals (Bridge Task 4)
    const badMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.75 });
    const okMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45 });
    const reinfMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.55, roughness: 0.3 });

    const addWeakSpot = (id: string, pos: [number, number, number], badMesh: THREE.Object3D, fixedMesh: THREE.Object3D) => {
      const g = new THREE.Group();
      g.position.set(pos[0], pos[1], pos[2]);
      fixedMesh.visible = false;
      g.add(badMesh, fixedMesh);
      this.bridgeWeakSpotsGroup.add(g);
      this.bridgeWeakSpotVisuals.set(id, { bad: badMesh, fixed: fixedMesh });
    };

    addWeakSpot(
      'pier_scour',
      [-8.5, 0.3, 2.3],
      new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.16, 8, 18), badMat),
      new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.95, 1.8), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 }))
    );
    addWeakSpot(
      'span_crack',
      [0, 1.65, 2.55],
      new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 0.32), badMat),
      new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 0.42), reinfMat)
    );
    addWeakSpot(
      'arch_bolt',
      [3.8, 4.9, 2.55],
      new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), badMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.6), okMat)
    );

    // 3 Flood-protection gabion walls
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
    const floodPositions: [number, number, number][] = [
      [-8.6, -0.25, 5.6],
      [8.6, -0.25, -5.6],
      [-8.6, -0.25, -5.6],
    ];
    this.floodGroups = floodPositions.map(([fx, fy, fz]) => {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.3), stoneMat);
        block.position.set(0, 0, (i - 1.5) * 1.35);
        block.castShadow = true;
        block.receiveShadow = true;
        g.add(block);
      }
      g.position.set(fx, fy, fz);
      g.visible = false;
      this.scene.add(g);
      return g;
    });

    this.setBridgeStyle('arch');
  }

  private buildBridgeBlueprint(style: BridgeStyle): void {
    this.bridgeBlueprintGroup.clear();
    const holoMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.48,
      roughness: 0.25,
    });
    const deckGhost = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.42, 5.2), holoMat);
    deckGhost.position.set(0, 1.85, 0);
    this.bridgeBlueprintGroup.add(deckGhost);

    for (const px of [-8.2, -3.2, 3.2, 8.2]) {
      const pierGhost = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, 4.4), holoMat);
      pierGhost.position.set(px, 0.4, 0);
      this.bridgeBlueprintGroup.add(pierGhost);
    }

    if (style === 'arch') {
      for (const z of [-2.4, 2.4]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-8.4, 2.1, z),
          new THREE.Vector3(-4.2, 5.4, z),
          new THREE.Vector3(0, 6.4, z),
          new THREE.Vector3(4.2, 5.4, z),
          new THREE.Vector3(8.4, 2.1, z),
        ]);
        this.bridgeBlueprintGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.22, 8, false), holoMat));
      }
    } else if (style === 'cable') {
      for (const z of [-2.5, 2.5]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8.4, 0.5), holoMat);
        pylon.position.set(0, 5.6, z);
        this.bridgeBlueprintGroup.add(pylon);
        for (const cx of [-7.5, -5.0, -2.8, 2.8, 5.0, 7.5]) {
          const s = new THREE.Vector3(0, 9.0, z);
          const e = new THREE.Vector3(cx, 2.1, z);
          const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, s.distanceTo(e), 6), holoMat);
          c.position.copy(s).lerp(e, 0.5);
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(s).normalize());
          this.bridgeBlueprintGroup.add(c);
        }
      }
    } else {
      for (const z of [-1.6, 1.6]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.72, 0.55), holoMat);
        girder.position.set(0, 1.35, z);
        this.bridgeBlueprintGroup.add(girder);
      }
    }
  }

  private buildQualitySystems(): void {
    this.scene.add(this.qualityGroup);
    this.qualityGroup.add(
      this.qualityLabGroup,
      this.qualityDefectsGroup,
      this.qualityGeodesyGroup,
      this.qualityAcceptanceGroup
    );

    // 1. Dedicated North-West Quality Inspection Pad & Mobile Field Lab Testing Station
    const labPad = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.22, 6.2),
      new THREE.MeshStandardMaterial({ map: this.concreteTex, roughness: 0.85 })
    );
    labPad.position.set(-15.5, 0.12, -8.2);
    labPad.receiveShadow = true;
    this.qualityLabGroup.add(labPad);

    const benchMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.82, 1.3), benchMat);
    bench.position.set(-13.8, 0.62, -7.2);
    bench.castShadow = true;
    this.qualityLabGroup.add(bench);

    // Hydraulic Concrete Compression Press
    const pressFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.35, 0.75), steelMat);
    pressFrame.position.set(-14.5, 1.5, -7.2);
    pressFrame.castShadow = true;
    this.qualityLabGroup.add(pressFrame);

    const sampleCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.34, 12),
      new THREE.MeshStandardMaterial({ map: this.concreteTex, roughness: 0.8 })
    );
    sampleCore.position.set(-14.5, 1.22, -7.2);
    this.qualityLabGroup.add(sampleCore);

    this.labPressPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.35, 10), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5 }));
    this.labPressPiston.position.set(-14.5, 1.66, -7.2);
    this.qualityLabGroup.add(this.labPressPiston);

    // Asphalt Core Samples + Thermal Probe
    const asphaltCoreMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 12), asphaltCoreMat);
      core.position.set(-13.3 + i * 0.32, 1.11, -7.3);
      this.qualityLabGroup.add(core);
    }
    this.labTempProbeMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.8,
    });
    const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.55, 8), this.labTempProbeMat);
    probe.position.set(-12.98, 1.34, -7.3);
    this.qualityLabGroup.add(probe);

    // Lab Telemetry Board
    const labSignFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.85, 0.16), benchMat);
    labSignFrame.position.set(-14.0, 2.85, -9.2);
    labSignFrame.rotation.y = -0.35;
    this.qualityLabGroup.add(labSignFrame);
    const labSignFace = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.68),
      new THREE.MeshBasicMaterial({ map: this.labBoard.texture })
    );
    labSignFace.position.set(-14.0, 2.85, -9.2);
    labSignFace.rotation.y = -0.35;
    labSignFace.translateZ(0.09);
    this.qualityLabGroup.add(labSignFace);

    // 2. 3D Defect Visuals (Crack, Loose Bridge Railing, Uncompacted Shoulder)
    const makeDefectPair = (
      pos: [number, number, number],
      badMesh: THREE.Object3D,
      fixedMesh: THREE.Object3D
    ) => {
      const g = new THREE.Group();
      g.position.set(pos[0], pos[1], pos[2]);
      g.add(badMesh, fixedMesh);
      fixedMesh.visible = false;
      this.qualityDefectsGroup.add(g);
      this.qualityDefectVisuals.push({ bad: badMesh, fixed: fixedMesh });
    };

    // Defect 0: Asphalt crack + warning cone
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const badCrack = new THREE.Group();
    const crackPatch = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.08, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.6 })
    );
    crackPatch.rotation.y = 0.4;
    const cone0 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), coneMat);
    cone0.position.set(0.8, 0.35, 0.4);
    badCrack.add(crackPatch, cone0);
    const fixedCrack = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.07, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45 })
    );
    makeDefectPair([-11.5, 1.35, 1.0], badCrack, fixedCrack);

    // Defect 1: Tilted bridge railing
    const badRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.32, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.7 })
    );
    badRail.rotation.x = 0.45;
    badRail.rotation.z = 0.16;
    const fixedRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.24, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.5 })
    );
    makeDefectPair([0.5, 2.65, 2.55], badRail, fixedRail);

    // Defect 2: Uncompacted shoulder
    const badShoulder = new THREE.Group();
    const rough = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.22, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xf59e0b, emissiveIntensity: 0.45 })
    );
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 8), coneMat);
    cone2.position.set(-0.8, 0.35, -0.3);
    badShoulder.add(rough, cone2);
    const fixedShoulder = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.16, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45 })
    );
    makeDefectPair([14.0, 0.3, -2.5], badShoulder, fixedShoulder);

    // 3. Geodesy & Geometry Kit (Laser tripod + 3m straightedge + warning highlights)
    const tripod = new THREE.Group();
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35 });
    for (let a = 0; a < 3; a++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 1.45, 6), yellowMat);
      const ang = (a / 3) * Math.PI * 2;
      leg.position.set(Math.cos(ang) * 0.28, 0.68, Math.sin(ang) * 0.28);
      leg.rotation.z = Math.cos(ang) * 0.22;
      leg.rotation.x = -Math.sin(ang) * 0.22;
      tripod.add(leg);
    }
    const laserHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.26), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
    laserHead.position.y = 1.48;
    tripod.add(laserHead);
    tripod.position.set(11.6, 0.22, 3.3);
    this.qualityGeodesyGroup.add(tripod);

    this.qualityLaserBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 7.0, 6),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
    );
    this.qualityLaserBeam.rotation.x = Math.PI / 2;
    this.qualityLaserBeam.position.set(11.6, 1.55, 0);
    this.qualityGeodesyGroup.add(this.qualityLaserBeam);

    // 3-meter Straightedge (рейка)
    const straightedge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.14), yellowMat);
    straightedge.position.set(15.2, 0.47, 0.8);
    this.qualityGeodesyGroup.add(straightedge);

    // Highlight patches for Slope (0.4% puddle zone) and Unevenness (9mm)
    const slopeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.65,
    });
    const slopePatch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.05, 2.4), slopeMat);
    slopePatch.position.set(13.5, 0.44, -1.0);
    const waveMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.72,
    });
    const wavePatch = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 2.2), waveMat);
    wavePatch.position.set(17.8, 0.44, 1.1);
    this.qualityGeodesyGroup.add(slopePatch, wavePatch);
    this.qualityGeodesyMarkers.push(slopePatch, wavePatch);

    // 4. Acceptance Sector Frames (West, Bridge, East)
    const sectorXs = [-16.0, 0.0, 16.0];
    for (const sx of sectorXs) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(3.8, 0.16, 8, 28),
        new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x10b981,
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.85,
        })
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(sx, sx === 0 ? 2.2 : 0.55, 0);
      this.qualityAcceptanceGroup.add(m);
      this.qualitySectorFrames.push(m);
    }

    this.qualityGroup.visible = false;
  }

  private buildGeodesySystem(): void {
    this.scene.add(this.geodesyGroup);
    const benchMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, roughness: 0.82 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.2 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.35 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });

    // Benchmark monument RP-0
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 1.1), benchMat);
    bench.position.set(11.5, 0.22, 4.4);
    bench.receiveShadow = true;
    this.geodesyGroup.add(bench);

    // Tripod + Total Station at RP-0
    this.geodesyTripodGroup.position.set(11.5, 0.35, 4.4);
    for (let a = 0; a < 3; a++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 1.55, 8), yellowMat);
      const ang = (a / 3) * Math.PI * 2;
      leg.position.set(Math.cos(ang) * 0.32, 0.72, Math.sin(ang) * 0.32);
      leg.rotation.z = Math.cos(ang) * 0.24;
      leg.rotation.x = -Math.sin(ang) * 0.24;
      leg.castShadow = true;
      this.geodesyTripodGroup.add(leg);
    }
    const stationHead = new THREE.Group();
    stationHead.position.set(0, 1.54, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.32), blueMat);
    body.castShadow = true;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.44, 12), yellowMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.y = 0.08;
    stationHead.add(body, lens);
    this.geodesyStationHead = stationHead;
    this.geodesyTripodGroup.add(stationHead);
    this.geodesyGroup.add(this.geodesyTripodGroup);

    // Dynamic laser beam connecting Total Station to target prism
    this.geodesyLaserBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    this.geodesyLaserBeam.visible = false;
    this.geodesyGroup.add(this.geodesyLaserBeam);

    // 3 Prism targets + elevation poles
    const prismCoords: [number, number, number][] = [
      [4.5, 2.08, 2.3],
      [16.0, 0.45, -2.6],
      [21.5, 0.75, -6.2],
    ];
    prismCoords.forEach(([px, py, pz]) => {
      const pg = new THREE.Group();
      pg.position.set(px, py, pz);
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8), s % 2 === 0 ? whiteMat : redMat);
        seg.position.y = 0.21 + s * 0.42;
        seg.castShadow = true;
        pg.add(seg);
      }
      const prism = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.75 })
      );
      prism.position.y = 2.28;
      pg.add(prism);
      this.geodesyGroup.add(pg);
      this.geodesyPrisms.push(pg);

      const elevPole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 2.8, 10),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.45, transparent: true, opacity: 0.72 })
      );
      elevPole.position.set(px + 0.5, py + 1.4, pz);
      elevPole.visible = false;
      this.geodesyGroup.add(elevPole);
      this.geodesyElevPoles.push(elevPole);
    });

    // Stakeout pegs (Road centerline vs Bridge pier axes)
    const makeStake = (sx: number, sy: number, sz: number) => {
      const g = new THREE.Group();
      g.position.set(sx, sy, sz);
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 1.0, 8), whiteMat);
      peg.position.y = 0.5;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 8), redMat);
      cap.position.y = 0.92;
      g.add(peg, cap);
      g.visible = false;
      this.geodesyGroup.add(g);
      return g;
    };

    for (const sx of [11, 15.5, 20, 24.5]) {
      this.geodesyStakesRoad.push(makeStake(sx, 0.4, 0));
    }
    this.geodesyCordRoad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 14.0, 6),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    this.geodesyCordRoad.rotation.z = Math.PI / 2;
    this.geodesyCordRoad.position.set(17.75, 1.25, 0);
    this.geodesyCordRoad.visible = false;
    this.geodesyGroup.add(this.geodesyCordRoad);

    for (const sx of [-8.2, -3.2, 3.2, 8.2]) {
      this.geodesyStakesBridge.push(makeStake(sx, 2.08, 2.35));
    }
    this.geodesyCordBridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 16.4, 6),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    this.geodesyCordBridge.rotation.z = Math.PI / 2;
    this.geodesyCordBridge.position.set(0, 2.95, 2.35);
    this.geodesyCordBridge.visible = false;
    this.geodesyGroup.add(this.geodesyCordBridge);

    // Pulsing Error Ring for Task 5
    this.geodesyErrorRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.1, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.9 })
    );
    this.geodesyErrorRing.rotation.x = Math.PI / 2;
    this.geodesyErrorRing.visible = false;
    this.geodesyGroup.add(this.geodesyErrorRing);

    this.geodesyGroup.visible = false;
  }

  private buildMachinerySystem(): void {
    this.scene.add(this.machineryGroup);
    const padMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, roughness: 0.85 });
    const bayPad = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 7.6), padMat);
    bayPad.position.set(18.0, 0.14, -5.8);
    bayPad.receiveShadow = true;
    this.machineryGroup.add(bayPad);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.8), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
    cabinet.position.set(22.2, 0.9, -8.8);
    cabinet.castShadow = true;
    this.machineryGroup.add(cabinet);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), frameMat);
    mast.position.set(13.2, 1.4, -8.6);
    this.machineryGroup.add(mast);

    this.machineryAlarmBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.75,
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), this.machineryAlarmBeaconMat);
    beacon.position.set(13.2, 2.8, -8.6);
    this.machineryGroup.add(beacon);

    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    for (const [cx, cz] of [[13.0, -2.5], [17.5, -2.5], [22.0, -2.5]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 8), coneMat);
      cone.position.set(cx, 0.48, cz);
      this.machineryGroup.add(cone);
    }

    // 4 Subsystem inspection rings around active machine
    const ringOffsets: [number, number][] = [
      [-1.3, -1.0],
      [1.3, -1.0],
      [-1.3, 1.0],
      [1.3, 1.0],
    ];
    for (const [rx, rz] of ringOffsets) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.08, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.7 })
      );
      r.rotation.x = Math.PI / 2;
      r.position.set(18.0 + rx, 0.48, 0.2 + rz);
      r.visible = false;
      this.machineryGroup.add(r);
      this.machineryCheckRings.push(r);
    }

    // Compacted operational pass strip on east road
    this.machineryPassStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.06, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35, transparent: true, opacity: 0.7 })
    );
    this.machineryPassStrip.position.set(18.0, 0.45, 0);
    this.machineryPassStrip.visible = false;
    this.machineryGroup.add(this.machineryPassStrip);

    this.machineryGroup.visible = false;
  }

  private buildUrbanSystem(): void {
    this.scene.add(this.urbanGroup);
    this.urbanGroup.add(
      this.urbanSidewalkGroup,
      this.urbanBikeLaneGroup,
      this.urbanBusLaneGroup,
      this.urbanCrosswalkGroup,
      this.urbanTrafficLightsGroup,
      this.urbanBusStopGroup,
      this.urbanSignsGroup,
      this.urbanRouteGroup
    );

    // Cross-street intersecting west highway at x = -22
    const crossRoad = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 0.14, 28),
      new THREE.MeshStandardMaterial({ map: this.asphaltTex, roughness: 0.8 })
    );
    crossRoad.position.set(-22.0, 0.35, 0);
    crossRoad.receiveShadow = true;
    this.urbanGroup.add(crossRoad);

    // Sidewalks along main urban avenue & cross-street
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0xe2e8f0, roughness: 0.85 });
    for (const sz of [-3.6, 3.6]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 1.5), sidewalkMat);
      sw.position.set(-22.0, 0.34, sz);
      sw.receiveShadow = true;
      this.urbanSidewalkGroup.add(sw);
    }

    // Green dedicated bike lane
    const bikeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.7 });
    const bikeLane = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 0.9), bikeMat);
    bikeLane.position.set(-22.0, 0.44, -2.55);
    this.urbanBikeLaneGroup.add(bikeLane);

    // Terracotta-red dedicated Public Transit Bus Lane
    const busLaneMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75 });
    const busLane = new THREE.Mesh(new THREE.BoxGeometry(24, 0.05, 1.25), busLaneMat);
    busLane.position.set(-22.0, 0.43, 1.75);
    this.urbanBusLaneGroup.add(busLane);

    // Zebra Crosswalk stripes at x = -18.5 & -25.5 & z = ±3.3
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    for (const cx of [-18.4, -25.6]) {
      for (let i = -3; i <= 3; i++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.34), stripeMat);
        st.position.set(cx, 0.45, i * 0.68);
        this.urbanCrosswalkGroup.add(st);
      }
    }
    for (const cz of [-3.2, 3.2]) {
      for (let i = -2; i <= 2; i++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 1.0), stripeMat);
        st.position.set(-22.0 + i * 0.76, 0.45, cz);
        this.urbanCrosswalkGroup.add(st);
      }
    }

    // Bus stop shelter
    const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
    const shelterGlassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.3), shelterFrameMat);
    roof.position.set(-15.5, 2.25, 3.6);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.08), shelterGlassMat);
    back.position.set(-15.5, 1.3, 4.15);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.45), new THREE.MeshStandardMaterial({ color: 0xfbbf24 }));
    bench.position.set(-15.5, 0.72, 3.85);
    this.urbanBusStopGroup.add(roof, back, bench);

    // Traffic lights at the 4 corners of intersection (-22, 0)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    for (const [lx, lz] of [[-19.0, -3.1], [-19.0, 3.1], [-25.0, -3.1], [-25.0, 3.1]]) {
      const g = new THREE.Group();
      g.position.set(lx, 0.35, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8), poleMat);
      pole.position.y = 1.7;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, 0.32), poleMat);
      box.position.y = 3.2;
      const nsRed = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.2 });
      const nsGreen = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.9 });
      const ewRed = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.9 });
      const ewGreen = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.2 });
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ewRed);
      b1.position.set(0.18, 3.38, 0);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ewGreen);
      b2.position.set(0.18, 3.05, 0);
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), nsRed);
      b3.position.set(0, 3.38, 0.18);
      const b4 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), nsGreen);
      b4.position.set(0, 3.05, 0.18);
      g.add(pole, box, b1, b2, b3, b4);
      this.urbanTrafficLightsGroup.add(g);
      this.urbanSignalBulbs.push({ nsRed, nsGreen, ewRed, ewGreen });
    }

    // Urban signs (40 km/h + Pedestrian crossing)
    for (const [sx, sz, col] of [[-17.2, 3.3, 0x0284c7], [-26.8, -3.3, 0xf59e0b]] as [number, number, number][]) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), poleMat);
      pole.position.y = 1.1;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.65), new THREE.MeshStandardMaterial({ color: col }));
      plate.position.y = 2.1;
      g.add(pole, plate);
      g.position.set(sx, 0.35, sz);
      this.urbanSignsGroup.add(g);
    }

    this.urbanGroup.visible = false;
  }

  private buildInsuranceSystem(): void {
    this.scene.add(this.insuranceGroup);

    // 4 Translucent Risk / Protection Domes across project site
    const zoneSpecs: [number, number, number, number][] = [
      [0, 1.6, 0, 5.2], // River & Bridge flood risk
      [-7.5, 4.2, -7.2, 4.0], // Tower crane & rigging risk
      [16.5, 0.8, 0, 4.5], // Active traffic & road works risk
      [-17.2, 1.0, 9.6, 4.2], // Material yard & equipment risk
    ];
    for (const [x, y, z, r] of zoneSpecs) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xf43f5e,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      dome.position.set(x, y - 0.5, z);
      this.insuranceGroup.add(dome);
      this.insuranceZoneDomes.push(dome);
    }

    // Dedicated Insurance Monitoring Board Stand near HQ plaza
    const standMat = new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.5 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 8), standMat);
    post.position.set(-10.2, 1.1, 8.6);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.9, 0.18), standMat);
    frame.position.set(-10.2, 2.85, 8.6);
    frame.rotation.y = 0.45;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(3.7, 1.72),
      new THREE.MeshBasicMaterial({ map: this.insuranceBoard.texture })
    );
    face.position.set(-10.2, 2.85, 8.6);
    face.rotation.y = 0.45;
    face.translateZ(0.1);
    this.insuranceGroup.add(post, frame, face);

    // Incident marker for Claim Investigation (Task 3)
    const incGroup = new THREE.Group();
    incGroup.position.set(-3.2, 2.2, 2.5);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.14, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    cone.position.y = 1.2;
    incGroup.add(ring, cone);
    incGroup.visible = false;
    this.insuranceIncidentMarker = incGroup;
    this.insuranceGroup.add(incGroup);

    this.insuranceGroup.visible = false;
  }

  private buildRoutePreviews(): void {
    const makePath = (points: THREE.Vector3[], color: number, target: THREE.Group) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.42, 8, false),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.55,
          roughness: 0.3,
          transparent: true,
          opacity: 0.85,
        })
      );
      target.add(tube);
      target.visible = false;
      this.scene.add(target);
    };

    makePath(
      [
        new THREE.Vector3(-24, 0.8, 0),
        new THREE.Vector3(0, 2.6, 0),
        new THREE.Vector3(14, 0.8, 10.5),
        new THREE.Vector3(26, 0.8, 2),
      ],
      0xf43f5e,
      this.routePreviews.swamp
    );
    makePath(
      [
        new THREE.Vector3(-24, 0.8, 0),
        new THREE.Vector3(0, 2.6, 0),
        new THREE.Vector3(15, 4.2, -13.5),
        new THREE.Vector3(26, 0.8, -2),
      ],
      0xf59e0b,
      this.routePreviews.hill
    );
    makePath(
      [
        new THREE.Vector3(-24, 0.8, 0),
        new THREE.Vector3(-10, 1.2, 0),
        new THREE.Vector3(0, 2.6, 0),
        new THREE.Vector3(12, 1.2, 0),
        new THREE.Vector3(26, 0.8, 0),
      ],
      0x10b981,
      this.routePreviews.valley
    );
  }

  private buildWeatherAndConfetti(): void {
    // Rain particles
    const rainCount = 360;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 60;
      rainPos[i * 3 + 1] = Math.random() * 26;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({ color: 0xcbe8ff, size: 0.25, transparent: true, opacity: 0.75 });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Work Steam / Dust Particles (for paving/compaction/earthworks)
    const wpCount = 48;
    const wpPos = new Float32Array(wpCount * 3);
    for (let i = 0; i < wpCount; i++) {
      wpPos[i * 3] = 16 + (Math.random() - 0.5) * 4;
      wpPos[i * 3 + 1] = 0.5 + Math.random() * 2.2;
      wpPos[i * 3 + 2] = (Math.random() - 0.5) * 3.2;
    }
    const wpGeo = new THREE.BufferGeometry();
    wpGeo.setAttribute('position', new THREE.BufferAttribute(wpPos, 3));
    const wpMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.35, transparent: true, opacity: 0.52 });
    this.workParticles = new THREE.Points(wpGeo, wpMat);
    this.workParticles.visible = false;
    this.scene.add(this.workParticles);

    // Celebratory Confetti particles
    const confCount = 240;
    const confPos = new Float32Array(confCount * 3);
    const confCol = new Float32Array(confCount * 3);
    const palette = [new THREE.Color(0xfbbf24), new THREE.Color(0x38bdf8), new THREE.Color(0x10b981), new THREE.Color(0xf43f5e)];
    for (let i = 0; i < confCount; i++) {
      confPos[i * 3] = (Math.random() - 0.5) * 32;
      confPos[i * 3 + 1] = 2 + Math.random() * 14;
      confPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
      const c = palette[i % palette.length];
      confCol[i * 3] = c.r;
      confCol[i * 3 + 1] = c.g;
      confCol[i * 3 + 2] = c.b;
    }
    const confGeo = new THREE.BufferGeometry();
    confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
    confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
    const confMat = new THREE.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, opacity: 0.92 });
    this.confettiPoints = new THREE.Points(confGeo, confMat);
    this.confettiPoints.visible = false;
    this.scene.add(this.confettiPoints);
  }

  private buildBurstPool(): void {
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.1, 8, 22),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
      const sparks: THREE.Mesh[] = [];
      for (let s = 0; s < 8; s++) {
        const sp = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.16, 0.16),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 })
        );
        group.add(sp);
        sparks.push(sp);
      }
      group.visible = false;
      this.scene.add(group);
      this.burstPool.push({ group, ring, sparks, age: 0, duration: 0.65, active: false });
    }
  }

  public spawnBurst(x: number, y: number, z: number, colorHex = 0xfbbf24): void {
    if (this.simplifiedMode) return;
    const slot = this.burstPool.find((b) => !b.active) ?? this.burstPool[0];
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.group.position.set(x, y, z);
    slot.group.visible = true;
    (slot.ring.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    (slot.ring.material as THREE.MeshBasicMaterial).opacity = 0.95;
    slot.ring.scale.setScalar(0.35);
    slot.sparks.forEach((sp, idx) => {
      const a = (idx / slot.sparks.length) * Math.PI * 2;
      sp.position.set(Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3);
      (sp.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (sp.material as THREE.MeshBasicMaterial).opacity = 1;
      sp.scale.setScalar(1);
    });
  }

  private async loadModel(path: string, targetScale: number): Promise<THREE.Group | null> {
    try {
      const gltf = await this.loader.loadAsync(path);
      const root = gltf.scene;
      root.scale.setScalar(targetScale);
      const box = new THREE.Box3().setFromObject(root);
      root.position.y -= box.min.y;
      root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      const wrapper = new THREE.Group();
      wrapper.add(root);
      return wrapper;
    } catch (err) {
      console.warn('Model load failed:', path, err);
      return null;
    }
  }

  private async loadGlbAssets(): Promise<void> {
    const [crane, excavator, truck, roller, worker, car, house, tree, paver, labVan] = await Promise.all([
      this.loadModel('assets/models/tower_crane.glb', 1.25),
      this.loadModel('assets/models/excavator.glb', 1.05),
      this.loadModel('assets/models/dump_truck.glb', 1.05),
      this.loadModel('assets/models/road_roller.glb', 1.0),
      this.loadModel('assets/models/worker.glb', 0.95),
      this.loadModel('assets/models/car.glb', 0.92),
      this.loadModel('assets/models/house.glb', 1.25),
      this.loadModel('assets/models/tree.glb', 1.3),
      this.loadModel('assets/models/asphalt_paver.glb', 1.35),
      this.loadModel('assets/models/lab_van.glb', 1.05),
    ]);

    if (crane) {
      crane.position.set(-7.5, 0.05, -7.2);
      this.scene.add(crane);
      this.craneJibPivot = crane;

      // Dynamic hoist cable + hook + optional suspended span girder
      this.craneRigGroup.position.set(this.craneTargetTrolley, 10.6, 0);
      this.craneCableMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 1, 6),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 })
      );
      this.craneCableMesh.scale.y = this.craneTargetHookDrop;
      this.craneCableMesh.position.y = -this.craneTargetHookDrop / 2;
      this.craneRigGroup.add(this.craneCableMesh);

      const hookBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.4, 0.45),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
      );
      this.craneHookGroup.add(hookBlock);
      this.cranePayloadMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.42, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.35, roughness: 0.4 })
      );
      this.cranePayloadMesh.position.y = -0.55;
      this.cranePayloadMesh.visible = false;
      this.craneHookGroup.add(this.cranePayloadMesh);
      this.craneHookGroup.position.y = -this.craneTargetHookDrop;
      this.craneRigGroup.add(this.craneHookGroup);
      this.craneRigGroup.visible = false;
      crane.add(this.craneRigGroup);
    }

    if (excavator) {
      excavator.position.set(14.5, 0.25, -5.2);
      excavator.rotation.y = -2.2;
      this.scene.add(excavator);
      this.excavatorObj = excavator;
    }

    if (truck) {
      truck.position.set(-16.5, 0.3, 6.2);
      truck.rotation.y = 0.2;
      this.scene.add(truck);
      this.dumpTruckObj = truck;

      // Two heavy test dump trucks for Bridge Load Test (hidden until loadtest)
      for (const [tx, tz] of [
        [-4.5, -1.1],
        [3.5, 1.1],
      ] as [number, number][]) {
        const tt = truck.clone();
        tt.scale.setScalar(0.92);
        tt.position.set(tx, 2.16, tz);
        tt.rotation.y = tz > 0 ? 0 : Math.PI;
        this.bridgeLoadTestGroup.add(tt);
        this.bridgeTestTrucks.push(tt);
      }
    }

    if (roller) {
      roller.position.set(17.5, 0.4, 1.3);
      roller.rotation.y = Math.PI;
      this.scene.add(roller);
      this.rollerObj = roller;
    }

    if (paver) {
      paver.position.set(16.0, 0.35, -6.5);
      paver.visible = false;
      this.scene.add(paver);
      this.paverObj = paver;
    }

    if (labVan) {
      labVan.position.set(-17.2, 0.28, -7.8);
      labVan.rotation.y = 0.25;
      labVan.visible = false;
      this.scene.add(labVan);
      this.labVanObj = labVan;
    }

    if (worker) {
      const workerCoords: [number, number, number, number][] = [
        [-9.2, 0.4, 3.6, 0.8],
        [-13.5, 0.3, 8.8, -0.6],
        [11.2, 0.4, -3.5, 2.4],
        [16.0, 0.4, 3.5, -1.9],
      ];
      for (const [wx, wy, wz, rot] of workerCoords) {
        const w = worker.clone();
        w.position.set(wx, wy, wz);
        w.rotation.y = rot;
        this.scene.add(w);
        this.workers.push(w);
      }
    }

    if (house) {
      const townHouses: [number, number, number][] = [
        [-30, -8.5, 0.2],
        [-26, -12, -0.3],
        [-32, 9.5, 1.4],
        [-27, 12.5, 0.6],
        [29, -9.2, -2.5],
        [33, -12.5, 2.8],
        [30, 9.0, -1.3],
        [26, 13.0, -0.4],
      ];
      for (const [hx, hz, rot] of townHouses) {
        const h = house.clone();
        h.position.set(hx, 0.3, hz);
        h.rotation.y = rot;
        this.scene.add(h);
      }
    }

    if (tree) {
      const treeCoords: [number, number][] = [
        [-22, -10], [-18, -14], [-12, -13], [-24, 10], [-20, 15],
        [12, -11], [19, -14], [24, -10], [11, 12], [22, 13], [27, 8],
        [-11, 14], [14, 15], [-34, -4], [34, 4],
      ];
      for (const [tx, tz] of treeCoords) {
        const t = tree.clone();
        const s = 0.85 + Math.random() * 0.45;
        t.scale.setScalar(s);
        t.position.set(tx, 0.2, tz);
        this.scene.add(t);
      }
    }

    if (car) {
      const colors = [0x2563eb, 0xdc2626, 0xf8fafc, 0x059669, 0xf59e0b, 0x7c3aed];
      for (let i = 0; i < 6; i++) {
        const c = car.clone();
        const col = colors[i % colors.length];
        c.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh && m.material) {
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            if (mat.name === 'CarBody') {
              mat.color.setHex(col);
            }
            m.material = mat;
          }
        });
        const dir = i % 2 === 0 ? 1 : -1;
        const laneZ = dir > 0 ? 1.25 : -1.25;
        if (dir < 0) c.rotation.y = Math.PI;
        const x = -30 + i * 11;
        c.position.set(x, this.getRoadY(x), laneZ);
        c.visible = this.trafficEnabled;
        this.scene.add(c);
        this.trafficCars.push({ mesh: c, laneZ, dir, speed: 5.5 + (i % 3) * 1.4, x });
      }
    }

    // Re-sync visibility states after async GLB load
    this.syncRoadVisuals();
    this.syncQualityVisibility();
  }

  private getRoadY(x: number): number {
    const ax = Math.abs(x);
    if (ax <= 9.0) return 2.16;
    if (ax >= 14.0) return 0.42;
    const t = (ax - 9.0) / 5.0;
    return THREE.MathUtils.lerp(2.16, 0.42, t);
  }

  // =========================================================
  // PUBLIC SCENE CONTROL API FOR TASKS
  // =========================================================

  public setAutoOrbit(enabled: boolean): void {
    this.autoOrbit = enabled;
  }

  public setSimplifiedMode(enabled: boolean): void {
    this.simplifiedMode = enabled;
    this.renderer.setPixelRatio(enabled ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !enabled;
    this.sunLight.castShadow = !enabled;
    this.renderer.shadowMap.needsUpdate = true;
    if (enabled && this.workParticles) {
      this.workParticles.visible = false;
    }
    this.handleResize();
  }

  private isPortrait(): boolean {
    return this.camera.aspect < 0.85;
  }

  private getPresetConfig(preset: CameraPreset): { pos: [number, number, number]; target: [number, number, number] } {
    const targets: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
      overview: { pos: [24, 20, 27], target: [0, 1.2, 0] },
      bridge: { pos: [14, 13, 18], target: [0, 1.8, 0] },
      bridge_close: { pos: [10, 9.5, 14], target: [0, 1.9, 0] },
      bridge_test: { pos: [2, 8.5, 20], target: [0, 2.0, 0] },
      road: { pos: [29, 14.5, 19], target: [20.5, 0.8, 0.2] },
      road_map: { pos: [16, 26, 22], target: [10, 0.5, 0] },
      road_close: { pos: [23, 8.8, 13.5], target: [17.5, 0.5, 0] },
      depot: { pos: [-25, 13.5, 20], target: [-14.5, 1.4, 10.0] },
      lab: { pos: [-24, 12.5, 4.5], target: [-15.2, 1.4, -7.8] },
      inspect: { pos: [12, 14, 19], target: [2, 1.2, 0] },
      finale: { pos: [20, 13, 21], target: [0, 2.0, 0] },
      geodesy: { pos: [21.5, 13.0, 16.5], target: [12.5, 1.2, -0.5] },
      geodesy_bridge: { pos: [14.5, 13.0, 19.5], target: [2.0, 1.8, 0.5] },
      machinery_yard: { pos: [28.0, 14.0, 18.0], target: [19.5, 1.0, -2.0] },
      machinery_work: { pos: [26.5, 11.5, 16.0], target: [19.5, 0.8, 0] },
      urban_map: { pos: [-16.0, 21.0, 21.0], target: [-19.0, 0.6, 0] },
      urban_street: { pos: [-16.5, 11.0, 15.5], target: [-20.5, 1.0, 0] },
      insurance_site: { pos: [22, 18, 25], target: [-3.5, 1.5, 1.5] },
      insurance_claim: { pos: [-16, 11.5, 17], target: [-6.5, 1.5, 2.5] },
    };
    const base = targets[preset];
    if (!this.isPortrait()) {
      return base;
    }

    const distScale =
      preset === 'overview' || preset === 'finale'
        ? 1.1
        : preset === 'bridge' || preset === 'bridge_close' || preset === 'bridge_test' || preset === 'inspect'
          ? 1.46
          : 1.32;
    const targetYOffset = preset === 'overview' || preset === 'finale' ? 0 : -2.6;
    const dx = base.pos[0] - base.target[0];
    const dy = base.pos[1] - base.target[1];
    const dz = base.pos[2] - base.target[2];
    const ty = base.target[1] + targetYOffset;
    return {
      pos: [base.target[0] + dx * distScale, ty + dy * distScale, base.target[2] + dz * distScale],
      target: [base.target[0], ty, base.target[2]],
    };
  }

  private applyPresetImmediate(preset: CameraPreset): void {
    this.lastPreset = preset;
    const cfg = this.getPresetConfig(preset);
    this.camera.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    this.controls.target.set(cfg.target[0], cfg.target[1], cfg.target[2]);
    this.controls.update();
  }

  public focusCamera(preset: CameraPreset): void {
    this.lastPreset = preset;
    const cfg = this.getPresetConfig(preset);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.controls.target);
    gsap.to(this.camera.position, {
      x: cfg.pos[0],
      y: cfg.pos[1],
      z: cfg.pos[2],
      duration: 0.9,
      ease: 'power2.out',
    });
    gsap.to(this.controls.target, {
      x: cfg.target[0],
      y: cfg.target[1],
      z: cfg.target[2],
      duration: 0.9,
      ease: 'power2.out',
    });
  }

  public setBridgeStyle(style: BridgeStyle): void {
    this.bridgeStyleGroup.clear();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.3, roughness: 0.4 });

    if (style === 'arch') {
      for (const z of [-2.55, 2.55]) {
        const archCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-8.4, 2.1, z),
          new THREE.Vector3(-4.2, 5.4, z),
          new THREE.Vector3(0, 6.4, z),
          new THREE.Vector3(4.2, 5.4, z),
          new THREE.Vector3(8.4, 2.1, z),
        ]);
        const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 28, 0.24, 8, false), accentMat);
        arch.castShadow = true;
        this.bridgeStyleGroup.add(arch);
        for (let sx = -6; sx <= 6; sx += 2) {
          const h = 4.2 - Math.abs(sx) * 0.42;
          const suspender = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 6), steelMat);
          suspender.position.set(sx, 2.1 + h / 2, z);
          this.bridgeStyleGroup.add(suspender);
        }
      }
    } else if (style === 'cable') {
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
      for (const z of [-2.65, 2.65]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.6, 0.55), pylonMat);
        pylon.position.set(0, 5.6, z);
        pylon.castShadow = true;
        this.bridgeStyleGroup.add(pylon);
        for (const cx of [-7.5, -5.2, -3.0, 3.0, 5.2, 7.5]) {
          const start = new THREE.Vector3(0, 9.2, z);
          const end = new THREE.Vector3(cx, 2.2, z);
          const dist = start.distanceTo(end);
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, dist, 6), steelMat);
          cable.position.copy(start).lerp(end, 0.5);
          cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
          this.bridgeStyleGroup.add(cable);
        }
      }
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 5.6), accentMat);
      crossBeam.position.set(0, 8.8, 0);
      this.bridgeStyleGroup.add(crossBeam);
    } else {
      const girderMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });
      for (const z of [-1.7, 1.7]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.72, 0.58), girderMat);
        girder.position.set(0, 1.25, z);
        girder.castShadow = true;
        this.bridgeStyleGroup.add(girder);
      }
    }

    if (this.bridgeMode === 'planning') {
      this.buildBridgeBlueprint(style);
    }
  }

  public setBridgeAssemblyStage(stage: number): void {
    const prev = this.bridgeAssemblyStage;
    this.bridgeAssemblyStage = stage;
    this.bridgeCustomPiersGroup.visible = false;
    this.bridgeSpanBaysGroup.visible = false;
    this.bridgePiersGroup.visible = stage >= 1;
    this.bridgeCapsGroup.visible = stage >= 2;
    this.bridgeDeckGroup.visible = stage >= 3;
    this.bridgeRailingsGroup.visible = stage >= 4;
    this.bridgeStyleGroup.visible = stage >= 4;

    if (stage > prev && !this.simplifiedMode) {
      const target =
        stage === 1
          ? this.bridgePiersGroup
          : stage === 2
            ? this.bridgeCapsGroup
            : stage === 3
              ? this.bridgeDeckGroup
              : this.bridgeStyleGroup;
      gsap.killTweensOf(target.position);
      target.position.y = -1.1;
      gsap.to(target.position, { y: 0, duration: 0.55, ease: 'back.out(1.4)' });
      this.spawnBurst(0, stage >= 3 ? 2.2 : 0.8, 0, 0xfbbf24);
    }
  }

  public setBridgePierLayout(pierXs: number[], previewOnly = false): void {
    this.bridgeCustomPiersGroup.clear();
    this.bridgeCustomPiersGroup.visible = true;
    this.bridgePiersGroup.visible = false;
    this.bridgeCapsGroup.visible = false;
    this.bridgeDeckGroup.visible = false;
    this.bridgeRailingsGroup.visible = false;
    this.bridgeStyleGroup.visible = false;

    const mat = previewOnly
      ? new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.58,
        })
      : new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0xe2e8f0, roughness: 0.72 });

    const capMat = previewOnly
      ? mat
      : new THREE.MeshStandardMaterial({ map: this.concreteTex, color: 0xcbd5e1, roughness: 0.7 });

    for (const px of pierXs) {
      for (const pz of [-1.8, 1.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 3.4, 12), mat);
        col.position.set(px, -0.45, pz);
        col.castShadow = !previewOnly;
        this.bridgeCustomPiersGroup.add(col);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 5.4), capMat);
      cap.position.set(px, 1.35, 0);
      cap.castShadow = !previewOnly;
      this.bridgeCustomPiersGroup.add(cap);
      if (!previewOnly) {
        this.spawnBurst(px, 1.35, 0, 0x10b981);
      }
    }
  }

  public setCraneState(opts: {
    manual: boolean;
    angle?: number;
    trolleyDist?: number;
    hookDrop?: number;
    carryingSpan?: boolean;
  }): void {
    this.craneManual = opts.manual;
    if (typeof opts.angle === 'number') this.craneTargetAngle = opts.angle;
    if (typeof opts.trolleyDist === 'number') this.craneTargetTrolley = opts.trolleyDist;
    if (typeof opts.hookDrop === 'number') this.craneTargetHookDrop = opts.hookDrop;
    this.craneRigGroup.visible = opts.manual;
    if (this.cranePayloadMesh) {
      this.cranePayloadMesh.visible = Boolean(opts.carryingSpan);
    }
  }

  public setBridgeSpanBays(mounted: [boolean, boolean, boolean], showBaseDeck = false): void {
    this.bridgeCustomPiersGroup.visible = false;
    this.bridgePiersGroup.visible = true;
    this.bridgeCapsGroup.visible = true;
    this.bridgeDeckGroup.visible = showBaseDeck;
    this.bridgeSpanBaysGroup.visible = !showBaseDeck;
    this.bridgeSpanBayMeshes.forEach((bay, idx) => {
      const wasVisible = bay.visible;
      bay.visible = mounted[idx];
      if (!wasVisible && mounted[idx] && !this.simplifiedMode) {
        gsap.killTweensOf(bay.position);
        bay.position.y = 2.8;
        gsap.to(bay.position, { y: 0, duration: 0.65, ease: 'bounce.out' });
        const bx = idx === 0 ? -6.1 : idx === 1 ? 0 : 6.1;
        this.spawnBurst(bx, 2.1, 0, 0xfbbf24);
      }
    });
  }

  public setBridgeInspection(active: boolean, spots?: { id: string; fixed: boolean }[]): void {
    this.bridgeWeakSpotsGroup.visible = active;
    if (spots) {
      for (const s of spots) {
        const v = this.bridgeWeakSpotVisuals.get(s.id);
        if (!v) continue;
        const wasFixed = v.fixed.visible;
        v.bad.visible = !s.fixed;
        v.fixed.visible = s.fixed;
        if (!wasFixed && s.fixed) {
          const p = v.fixed.parent?.position;
          if (p) this.spawnBurst(p.x, p.y + 0.5, p.z, 0x10b981);
        }
      }
    }
  }

  public setBridgeLoadTest(opts: {
    active: boolean;
    deflectionAmp?: number;
    loadStatuses?: ('safe' | 'over')[];
  }): void {
    if (typeof opts.deflectionAmp === 'number') {
      this.bridgeDeflectionAmp = opts.deflectionAmp;
    }
    this.setBridgeTaskMode('loadtest', {
      style: 'arch',
      stage: 4,
      loadStatuses: opts.loadStatuses,
      testingActive: opts.active,
    });
  }

  public setBridgeTaskMode(
    mode: BridgeTaskMode,
    opts?: {
      style?: BridgeStyle;
      stage?: number;
      trusses?: [number, number, number];
      loadStatuses?: ('safe' | 'over')[];
      testingActive?: boolean;
    }
  ): void {
    this.bridgeMode = mode;
    if (mode !== 'loadtest') {
      this.bridgeDeckGroup.position.y = 0;
      this.bridgeStyleGroup.position.y = 0;
    }
    if (opts?.style) {
      this.setBridgeStyle(opts.style);
    }
    if (typeof opts?.stage === 'number') {
      this.setBridgeAssemblyStage(opts.stage);
    }
    if (opts?.trusses) {
      this.setBridgeTrusses(opts.trusses);
    }

    this.bridgePrepGroup.visible = mode === 'planning' || (mode === 'assembly' && this.bridgeAssemblyStage < 4);
    this.bridgeBlueprintGroup.visible = mode === 'planning';
    if (mode === 'planning') {
      this.buildBridgeBlueprint(opts?.style ?? 'arch');
    }

    this.bridgeLoadTestGroup.visible = mode === 'loadtest';
    this.bridgeTestingActive = Boolean(opts?.testingActive);
    if (this.bridgeScanBeam) {
      this.bridgeScanBeam.visible = this.bridgeTestingActive;
    }
    if (opts?.loadStatuses) {
      opts.loadStatuses.forEach((st, idx) => {
        const mesh = this.bridgeSpanStatusMeshes[idx];
        if (!mesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const hex = st === 'safe' ? 0x10b981 : 0xf43f5e;
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      });
    }

    this.floodWaterOffset = mode === 'flood' ? 0.36 : 0;

    const bridgeOpen = mode === 'complete';
    this.setTrafficEnabled(bridgeOpen);
  }

  public setBridgeTrusses(spanCounts: [number, number, number]): void {
    this.bridgeTrussGroup.clear();
    const trussMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.45, roughness: 0.35 });
    const spanXs = [-5.7, 0, 5.7];
    spanCounts.forEach((count, idx) => {
      for (let i = 0; i < count; i++) {
        for (const z of [-2.4, 2.4]) {
          const brace = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.2), trussMat);
          brace.position.set(spanXs[idx] + (i - (count - 1) / 2) * 1.25, 1.25, z);
          this.bridgeTrussGroup.add(brace);
        }
      }
    });
  }

  public setFloodProtection(index: number, placed: boolean): void {
    const g = this.floodGroups[index];
    if (!g) return;
    g.visible = placed;
    if (placed && !this.simplifiedMode) {
      gsap.killTweensOf(g.position);
      g.position.y = 1.6;
      gsap.to(g.position, { y: -0.25, duration: 0.5, ease: 'bounce.out' });
    } else if (placed) {
      g.position.y = -0.25;
    }
    if (this.floodGroups.every((x) => x.visible)) {
      this.floodWaterOffset = 0;
    }
  }

  public setRoutePreview(route: RoutePreviewId): void {
    this.routePreviews.swamp.visible = route === 'swamp';
    this.routePreviews.hill.visible = route === 'hill';
    this.routePreviews.valley.visible = route === 'valley';
  }

  public setCustomRoutePoints(pts: [number, number, number][] | null, colorHex = 0x38bdf8): void {
    this.customRouteGroup.clear();
    if (!pts || pts.length < 2) return;
    const vectors = pts.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(vectors);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.42, 8, false),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.customRouteGroup.add(tube);

    const pinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.6 });
    for (const v of vectors) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 8), pinMat);
      pin.position.set(v.x, v.y + 0.65, v.z);
      this.customRouteGroup.add(pin);
    }
  }

  public setRoadMachineActive(machine: RoadMachineId, progress = 0): void {
    this.activeRoadMachine = machine;
    this.activeRoadMachineProgress = THREE.MathUtils.clamp(progress, 0, 1);
    this.syncRoadVisuals();
  }

  public setRoadDefectsMode(active: boolean, fixed?: boolean[]): void {
    this.roadDefectsGroup.visible = active;
    if (fixed) {
      fixed.forEach((isFixed, idx) => {
        const pair = this.roadDefectVisuals[idx];
        if (!pair) return;
        const wasFixed = pair.fixed.visible;
        pair.bad.visible = !isFixed;
        pair.fixed.visible = isFixed;
        if (!wasFixed && isFixed) {
          const p = pair.fixed.parent?.position;
          if (p) this.spawnBurst(p.x, p.y + 0.4, p.z, 0x10b981);
        }
      });
    }
  }

  public setRoadConstructionStage(
    stage: number,
    opts?: { cutPct?: number; machines?: string[]; paverProgress?: number; compacted?: boolean; hasBinder?: boolean }
  ): void {
    this.roadStage = THREE.MathUtils.clamp(stage, 0, 6);
    if (typeof opts?.cutPct === 'number') this.roadCutPct = opts.cutPct;
    if (opts?.machines) this.roadAssignedMachines = [...opts.machines];
    if (typeof opts?.paverProgress === 'number') this.roadPaverProgress = opts.paverProgress;
    if (typeof opts?.compacted === 'boolean') this.roadCompacted = opts.compacted;
    if (typeof opts?.hasBinder === 'boolean') this.roadHasBinder = opts.hasBinder;
    this.syncRoadVisuals();
  }

  private syncRoadVisuals(): void {
    const st = this.roadStage;
    this.roadSurveyGroup.visible = st === 0;
    this.roadSubgradeGroup.visible = st >= 1;
    this.roadEarthMoundsGroup.visible = st === 1;
    this.roadSandGroup.visible = st >= 2;
    this.roadGravelGroup.visible = st >= 3;
    this.roadBinderGroup.visible = st >= 4 || (st === 3 && this.roadHasBinder);
    this.roadAsphaltGroup.visible = st >= 4;
    this.roadShouldersGroup.visible = st >= 5;

    // Update earthwork mounds based on cut/fill slider (50% = balanced flat!)
    if (this.earthCutMound && this.earthFillMound) {
      const imbalance = Math.abs(this.roadCutPct - 50) / 40; // 0..1
      const cutScale = 0.25 + (this.roadCutPct / 100) * 1.4;
      const fillScale = 0.25 + ((100 - this.roadCutPct) / 100) * 1.4;
      this.earthCutMound.scale.set(1, Math.max(0.18, cutScale * (0.4 + imbalance * 0.6)), 1);
      this.earthFillMound.scale.set(1, Math.max(0.18, fillScale * (0.4 + imbalance * 0.6)), 1);
    }

    // Asphalt appearance: Stage 4 (hot mix) vs Stage 5-6 (compacted)
    const isFreshHot = st === 4 || (st === 5 && !this.roadCompacted);
    this.eastAsphaltMat.color.setHex(isFreshHot ? 0x2a2f38 : 0xffffff);
    this.eastAsphaltMat.roughness = isFreshHot ? 0.94 : 0.72;
    this.westAsphaltMat.color.setHex(isFreshHot ? 0x2a2f38 : 0xffffff);
    this.westAsphaltMat.roughness = isFreshHot ? 0.94 : 0.72;

    if (st === 4) {
      // Dynamic asphalt strip advancing behind paver past bridge ramp (x = 15.2..23.0)
      const paverX = 15.2 + this.roadPaverProgress * 7.8;
      const len = Math.max(1.8, paverX - 1.0 - 9.0);
      this.eastAsphaltMesh.scale.x = len;
      this.eastAsphaltMesh.position.x = 9.0 + len / 2;
    } else {
      this.eastAsphaltMesh.scale.x = 29;
      this.eastAsphaltMesh.position.x = 23.5;
    }

    // Grader visibility during machine sequence
    this.graderGroup.visible = this.activeRoadMachine === 'grader';
    if (this.activeRoadMachine === 'grader') {
      this.graderGroup.position.set(12.5 + this.activeRoadMachineProgress * 12.0, 0.2, 0);
    }

    // Paver visibility & initial placement
    if (this.paverObj) {
      this.paverObj.visible = st === 4 || this.activeRoadMachine === 'paver';
      if (this.paverObj.visible) {
        const prog = this.activeRoadMachine === 'paver' ? this.activeRoadMachineProgress : this.roadPaverProgress;
        this.paverObj.position.set(15.2 + prog * 7.8, 0.34, 0);
        this.paverObj.rotation.y = 0;
      }
    }

    // Work particles active during earthworks, sand spreading, gravel compaction, paving, rolling
    this.workParticlesActive =
      !this.simplifiedMode && ((st >= 1 && st <= 5) || this.activeRoadMachine !== 'none');
    if (this.workParticles) {
      this.workParticles.visible = this.workParticlesActive;
    }

    // Traffic enabled only at Stage 6 (and when bridge isn't disassembled)
    if (st < 6) {
      this.setTrafficEnabled(false);
    }
  }

  public setRoadLayer(layer: RoadLayer, hasBinder = false): void {
    this.roadHasBinder = hasBinder || layer === 'binder' || layer === 'asphalt';
    const map: Record<RoadLayer, number> = { dirt: 1, sand: 2, gravel: 3, binder: 3, asphalt: 5 };
    this.setRoadConstructionStage(map[layer], {
      compacted: layer === 'asphalt',
      hasBinder: this.roadHasBinder,
    });
    this.spawnBurst(18, 0.5, 0, 0xfbbf24);
  }

  public setRoadEquipment(opts: { markings: boolean; signs: boolean; guardrails: boolean; lights: boolean }): void {
    this.roadMarkingsGroup.visible = opts.markings;
    this.roadSignsGroup.visible = opts.signs;
    this.roadGuardrailsGroup.visible = opts.guardrails;
    this.roadLightsGroup.visible = opts.lights;
  }

  public setTrafficEnabled(enabled: boolean): void {
    this.trafficEnabled = enabled;
    for (const c of this.trafficCars) {
      c.mesh.visible = enabled;
    }
  }

  public setEconomyState(opts: EconomySceneOpts): void {
    this.economyStatus = opts.status;
    this.hqBoard.update({
      budgetPct: opts.budgetPct,
      status: opts.status,
      headline: opts.headline,
      subline: opts.subline,
    });

    const beaconColor =
      opts.status === 'overrun' ? 0xf43f5e : opts.status === 'warning' ? 0xf59e0b : 0x10b981;
    this.hqBeaconMat.color.setHex(beaconColor);
    this.hqBeaconMat.emissive.setHex(beaconColor);

    const supplyCount = opts.supplyLevel ?? (opts.status === 'overrun' ? 1 : 3);
    this.hqSupplyCrates.forEach((crate, idx) => {
      crate.visible = idx < supplyCount;
    });

    const invColor = opts.invoiceAlert ? 0xf43f5e : 0x10b981;
    this.hqInvoiceFlagMat.color.setHex(invColor);
    this.hqInvoiceFlagMat.emissive.setHex(invColor);
    this.hqTarpsGroup.visible = Boolean(opts.tarpsDeployed);

    // Site construction speed reacts directly to financial health
    this.siteActivityScale = opts.status === 'overrun' ? 0.22 : opts.status === 'warning' ? 0.58 : 1.0;
  }

  public setQualityState(opts: QualitySceneOpts): void {
    this.qualityMode = opts.mode;
    this.syncQualityVisibility();

    if (opts.mode === 'lab') {
      const temp = opts.temp ?? 115;
      const mpa = opts.mpa ?? 28;
      const compaction = opts.compaction ?? 92;
      const passed = Boolean(opts.labPassed);
      this.labBoard.update({ temp, mpa, compaction, passed });
      const tOk = temp >= 140 && temp <= 160;
      const probeColor = passed ? 0x10b981 : tOk ? 0xfbbf24 : temp < 140 ? 0x38bdf8 : 0xf43f5e;
      this.labTempProbeMat.color.setHex(probeColor);
      this.labTempProbeMat.emissive.setHex(probeColor);
    }

    if (opts.mode === 'defects' && opts.defectsFixed) {
      opts.defectsFixed.forEach((fixed, idx) => {
        const pair = this.qualityDefectVisuals[idx];
        if (!pair) return;
        pair.bad.visible = !fixed;
        pair.fixed.visible = fixed;
      });
    }

    if (opts.mode === 'geodesy') {
      const ok = Boolean(opts.geodesyVerified);
      const col = ok ? 0x10b981 : 0xf43f5e;
      if (this.qualityLaserBeam) {
        (this.qualityLaserBeam.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0x10b981 : 0xf43f5e);
      }
      this.qualityGeodesyMarkers.forEach((m, i) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        const c = ok ? 0x10b981 : i === 0 ? 0x38bdf8 : 0xf59e0b;
        mat.color.setHex(c);
        mat.emissive.setHex(c);
      });
      void col;
    }

    if (opts.mode === 'acceptance' && opts.sectorStatuses) {
      opts.sectorStatuses.forEach((st, idx) => {
        const frame = this.qualitySectorFrames[idx];
        if (!frame) return;
        const mat = frame.material as THREE.MeshStandardMaterial;
        const c = st === 'ok' ? 0x10b981 : 0xf43f5e;
        mat.color.setHex(c);
        mat.emissive.setHex(c);
      });
    }
  }

  private syncQualityVisibility(): void {
    const m = this.qualityMode;
    this.qualityGroup.visible = m !== 'hidden';
    this.qualityLabGroup.visible = m === 'lab';
    this.qualityDefectsGroup.visible = m === 'defects';
    this.qualityGeodesyGroup.visible = m === 'geodesy';
    this.qualityAcceptanceGroup.visible = m === 'acceptance';
    if (this.labVanObj) {
      this.labVanObj.visible = m === 'lab' || m === 'geodesy';
    }
  }

  public setGeodesyState(opts: GeodesySceneOpts): void {
    this.geodesyVisible = opts.visible;
    this.geodesyGroup.visible = opts.visible;
    if (!opts.visible) return;

    this.geodesyTripodGroup.visible = opts.tripodPlaced ?? true;
    if (this.geodesyStationHead) {
      this.geodesyStationHead.visible = opts.instrumentPlaced ?? true;
    }
    this.geodesyLeveled = opts.leveled ?? true;
    if (this.geodesyTripodGroup) {
      this.geodesyTripodGroup.rotation.z = this.geodesyLeveled ? 0 : 0.09;
    }

    const prismPlaced = opts.prismPlaced ?? true;
    this.geodesyPrisms.forEach((p, idx) => {
      p.visible = prismPlaced;
      const isFaulty = opts.errorStationIdx === idx && !opts.errorFixed;
      p.rotation.z = isFaulty ? 0.24 : 0;
    });

    if (this.geodesyLaserBeam) {
      const aimIdx = opts.aimTargetIdx;
      if (typeof aimIdx === 'number' && this.geodesyPrisms[aimIdx] && this.geodesyStationHead?.visible) {
        const start = new THREE.Vector3(11.5, 1.92, 4.4);
        const tp = this.geodesyPrisms[aimIdx].position;
        const end = new THREE.Vector3(tp.x, tp.y + 2.28, tp.z);
        const dist = start.distanceTo(end);
        this.geodesyLaserBeam.visible = true;
        this.geodesyLaserBeam.scale.set(1, dist, 1);
        this.geodesyLaserBeam.position.copy(start).lerp(end, 0.5);
        this.geodesyLaserBeam.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          end.clone().sub(start).normalize()
        );
        if (this.geodesyStationHead) {
          this.geodesyStationHead.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
        }
      } else {
        this.geodesyLaserBeam.visible = false;
      }
    }

    this.geodesyElevPoles.forEach((pole) => {
      pole.visible = Boolean(opts.showElevations);
    });

    const stakeCount = opts.stakeoutCount ?? 0;
    const mode = opts.stakeoutMode ?? 'road';
    this.geodesyStakesRoad.forEach((s, i) => {
      s.visible = mode === 'road' && i < stakeCount;
    });
    if (this.geodesyCordRoad) {
      this.geodesyCordRoad.visible = mode === 'road' && stakeCount >= 4;
    }
    this.geodesyStakesBridge.forEach((s, i) => {
      s.visible = mode === 'bridge' && i < stakeCount;
    });
    if (this.geodesyCordBridge) {
      this.geodesyCordBridge.visible = mode === 'bridge' && stakeCount >= 4;
    }

    if (this.geodesyErrorRing) {
      if (typeof opts.errorStationIdx === 'number' && this.geodesyPrisms[opts.errorStationIdx]) {
        const ep = this.geodesyPrisms[opts.errorStationIdx].position;
        this.geodesyErrorRing.position.set(ep.x, ep.y + 0.12, ep.z);
        this.geodesyErrorRing.visible = true;
        const col = opts.errorFixed ? 0x10b981 : 0xf43f5e;
        const mat = this.geodesyErrorRing.material as THREE.MeshStandardMaterial;
        mat.color.setHex(col);
        mat.emissive.setHex(col);
      } else {
        this.geodesyErrorRing.visible = false;
      }
    }
  }

  public setMachineryState(opts: MachinerySceneOpts): void {
    this.machineryVisible = opts.visible;
    this.machineryOpts = { ...opts };
    this.machineryGroup.visible = opts.visible;
    if (!opts.visible) return;

    const beaconColor = opts.malfunction && !opts.repaired ? 0xf43f5e : opts.toolActive ? 0xfbbf24 : 0x10b981;
    this.machineryAlarmBeaconMat.color.setHex(beaconColor);
    this.machineryAlarmBeaconMat.emissive.setHex(beaconColor);

    const checks = opts.checkStates ?? [];
    this.machineryCheckRings.forEach((ring, idx) => {
      ring.visible = checks.length > 0;
      if (checks.length > 0) {
        const ok = Boolean(checks[idx]);
        const mat = ring.material as THREE.MeshStandardMaterial;
        mat.color.setHex(ok ? 0x10b981 : 0xfbbf24);
        mat.emissive.setHex(ok ? 0x10b981 : 0xf59e0b);
      }
    });

    if (this.machineryPassStrip) {
      const passes = opts.passesDone ?? 0;
      const dx = opts.driveX ?? 0;
      const activeProg = passes > 0 ? Math.min(1, passes / 3) : dx;
      this.machineryPassStrip.visible = activeProg > 0.02 || Boolean(opts.toolActive);
      const len = Math.max(1.0, activeProg * 14.0);
      this.machineryPassStrip.scale.x = len;
      this.machineryPassStrip.position.x = 11.5 + len / 2;
    }

    this.workParticlesActive =
      !this.simplifiedMode && Boolean(opts.toolActive || (opts.malfunction && !opts.repaired));
    if (this.workParticles) {
      this.workParticles.visible = this.workParticlesActive;
    }
  }

  public setUrbanState(opts: UrbanSceneOpts): void {
    this.urbanVisible = opts.visible;
    this.urbanGroup.visible = opts.visible;
    if (!opts.visible) return;

    this.urbanSidewalkGroup.visible = opts.showSidewalks ?? true;
    this.urbanBikeLaneGroup.visible = opts.showBikeLane ?? false;
    this.urbanBusLaneGroup.visible = opts.showBusLane ?? false;
    this.urbanCrosswalkGroup.visible = opts.showCrosswalk ?? false;
    this.urbanTrafficLightsGroup.visible = opts.showTrafficLights ?? false;
    this.urbanBusStopGroup.visible = opts.showBusStop ?? false;
    this.urbanSignsGroup.visible = opts.showSigns ?? false;
    this.urbanSignalPhase = opts.signalPhase ?? 'ew_green';
    this.urbanSimRunning = Boolean(opts.simRunning);

    this.urbanRouteGroup.clear();
    if (opts.routeMode && opts.routeMode !== 'none') {
      const pts =
        opts.routeMode === 'transit'
          ? [
              new THREE.Vector3(-32, 0.9, 1.5),
              new THREE.Vector3(-22, 0.9, 1.5),
              new THREE.Vector3(-14, 0.9, 1.5),
              new THREE.Vector3(0, 2.6, 0),
            ]
          : opts.routeMode === 'direct'
            ? [
                new THREE.Vector3(-32, 0.9, -1.2),
                new THREE.Vector3(-22, 0.9, -8.5),
                new THREE.Vector3(-12, 0.9, -1.2),
                new THREE.Vector3(0, 2.6, 0),
              ]
            : [
                new THREE.Vector3(-32, 0.9, 8.5),
                new THREE.Vector3(-22, 0.9, 11.0),
                new THREE.Vector3(-10, 0.9, 2.0),
                new THREE.Vector3(0, 2.6, 0),
              ];
      const col = opts.routeMode === 'transit' ? 0x10b981 : opts.routeMode === 'direct' ? 0xf59e0b : 0x38bdf8;
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 32, 0.36, 8, false),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, transparent: true, opacity: 0.85 })
      );
      this.urbanRouteGroup.add(tube);
    }

    this.applyUrbanSignalColors(this.urbanSignalPhase);
  }

  private applyUrbanSignalColors(phase: 'ns_green' | 'ew_green' | 'ped_all'): void {
    const ewGo = phase === 'ew_green';
    const nsGo = phase === 'ns_green';
    for (const b of this.urbanSignalBulbs) {
      b.ewGreen.emissiveIntensity = ewGo ? 1.2 : 0.1;
      b.ewRed.emissiveIntensity = ewGo ? 0.1 : 1.1;
      b.nsGreen.emissiveIntensity = nsGo ? 1.2 : 0.1;
      b.nsRed.emissiveIntensity = nsGo ? 0.1 : 1.1;
    }
  }

  public setInsuranceState(opts: InsuranceSceneOpts): void {
    this.insuranceVisible = opts.visible;
    this.insuranceGroup.visible = opts.visible;
    if (!opts.visible) return;

    const states = opts.zoneStates ?? ['risk', 'risk', 'risk', 'risk'];
    this.insuranceZoneDomes.forEach((dome, idx) => {
      const st = states[idx] ?? 'risk';
      const mat = dome.material as THREE.MeshStandardMaterial;
      const hex = st === 'insured' ? 0x10b981 : st === 'assessed' ? 0xfbbf24 : 0xf43f5e;
      mat.color.setHex(hex);
      mat.emissive.setHex(hex);
      mat.opacity = st === 'insured' ? 0.2 : 0.28;
    });

    if (this.insuranceIncidentMarker) {
      this.insuranceIncidentMarker.visible = Boolean(opts.incidentActive);
      if (opts.incidentActive) {
        const col = opts.incidentResolved ? 0x10b981 : 0xf43f5e;
        this.insuranceIncidentMarker.children.forEach((c) => {
          const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.color.setHex(col);
          mat.emissive.setHex(col);
        });
      }
    }

    if (typeof opts.coveragePct === 'number' || opts.headline || opts.status) {
      this.insuranceBoard.update({
        coveragePct: opts.coveragePct ?? 50,
        status: opts.status ?? 'uninsured',
        headline: opts.headline ?? 'Страховая защита СМР',
        subline: opts.subline ?? 'Оценка и покрытие рисков',
      });
    }
  }

  public setRain(active: boolean): void {
    this.rainActive = active;
    if (this.rainPoints) this.rainPoints.visible = active;
    this.scene.background = new THREE.Color(active ? 0x5c738a : 0x9bd4f5);
    this.sunLight.intensity = active ? 1.2 : 2.7;
  }

  public setCelebration(active: boolean): void {
    this.confettiActive = active;
    if (this.confettiPoints) this.confettiPoints.visible = active && !this.simplifiedMode;
    if (active) {
      this.setRain(false);
      this.setBridgeTaskMode('complete', { style: 'arch', stage: 4 });
      this.setRoadConstructionStage(6, { compacted: true });
      this.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
      this.setQualityState({ mode: 'hidden' });
      this.setGeodesyState({ visible: false });
      this.setMachineryState({ visible: false });
      this.setUrbanState({ visible: false });
      this.setInsuranceState({ visible: false });
      this.setEconomyState({
        budgetPct: 90,
        status: 'healthy',
        headline: 'ОБЪЕКТ СДАН В СРОК!',
        subline: 'Магистраль открыта для движения',
        supplyLevel: 3,
      });
      this.setTrafficEnabled(true);
      this.setRoutePreview('none');
      this.clearHotspots();
    }
  }

  public resetToCompleteDiorama(): void {
    this.setRain(false);
    this.confettiActive = false;
    if (this.confettiPoints) this.confettiPoints.visible = false;
    this.siteActivityScale = 1.0;
    this.economyStatus = 'healthy';
    this.roadAssignedMachines = [];
    this.activeRoadMachine = 'none';
    this.roadHasBinder = true;
    this.craneManual = false;
    this.craneRigGroup.visible = false;
    this.bridgeCustomPiersGroup.visible = false;
    this.bridgeSpanBaysGroup.visible = false;
    this.bridgeWeakSpotsGroup.visible = false;
    this.roadDefectsGroup.visible = false;
    this.customRouteGroup.clear();
    this.setGeodesyState({ visible: false });
    this.setMachineryState({ visible: false });
    this.setUrbanState({ visible: false });
    this.setInsuranceState({ visible: false });
    this.setBridgeTaskMode('complete', { style: 'arch', stage: 4, trusses: [0, 0, 0] });
    this.floodGroups.forEach((g) => (g.visible = false));
    this.setRoadConstructionStage(6, { compacted: true, cutPct: 50, paverProgress: 1, hasBinder: true });
    this.setRoadEquipment({ markings: true, signs: true, guardrails: true, lights: true });
    this.setQualityState({ mode: 'hidden' });
    this.setEconomyState({
      budgetPct: 75,
      status: 'healthy',
      headline: 'План: 100 млн ₽',
      subline: 'Строительство по графику',
      supplyLevel: 3,
      invoiceAlert: false,
      tarpsDeployed: false,
    });
    this.setTrafficEnabled(true);
    this.setRoutePreview('none');
    this.clearHotspots();
  }

  public projectWorldToNormalized(pos: [number, number, number]): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(pos[0], pos[1], pos[2]);
    v.project(this.camera);
    const visible = v.z >= -1 && v.z <= 1;
    return {
      x: (v.x + 1) * 0.5,
      y: (1 - v.y) * 0.5,
      visible,
    };
  }

  // =========================================================
  // 3D INTERACTIVE HOTSPOTS
  // =========================================================

  public setHotspots(defs: HotspotDef[], onClick: (id: string) => void): void {
    this.clearHotspots();
    this.onHotspotClick = onClick;

    for (const def of defs) {
      const g = new THREE.Group();
      g.position.set(def.position[0], def.position[1], def.position[2]);

      const color = def.resolved ? 0x10b981 : def.color;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.14, 10, 24),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.75,
        })
      );
      ring.rotation.x = Math.PI / 2;
      g.add(ring);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.85,
        })
      );
      beacon.position.y = 1.3;
      g.add(beacon);

      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.9, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 0.8;
      hitMesh.userData.hotspotId = def.id;
      g.add(hitMesh);

      this.hotspotGroup.add(g);
      this.hotspotMeshes.set(def.id, { group: g, ring, hitMesh, def });
    }
  }

  public clearHotspots(): void {
    this.hotspotGroup.clear();
    this.hotspotMeshes.clear();
    this.onHotspotClick = null;
    this.canvas.style.cursor = 'default';
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.hotspotMeshes.size === 0 || e.pointerType === 'touch') return;
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      Array.from(this.hotspotMeshes.values()).map((h) => h.hitMesh),
      false
    );
    this.canvas.style.cursor = hits.length > 0 ? 'pointer' : 'default';
  }

  private handlePointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  private handlePointerUp(e: PointerEvent): void {
    const start = this.pointerDownPos;
    this.pointerDownPos = null;
    if (this.hotspotMeshes.size === 0 || !this.onHotspotClick) return;
    if (start) {
      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (dist > 14) return;
    }
    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      Array.from(this.hotspotMeshes.values()).map((h) => h.hitMesh),
      false
    );
    if (hits.length > 0) {
      const id = hits[0].object.userData.hotspotId as string;
      if (id) this.onHotspotClick(id);
    }
  }

  // =========================================================
  // SIMULATION & RENDER LOOP
  // =========================================================

  public step(dt: number): void {
    const clamped = Math.min(dt, 0.05);
    const activeDt = clamped * this.siteActivityScale;
    this.elapsed += activeDt;

    if (this.autoOrbit) {
      const r = Math.hypot(this.camera.position.x, this.camera.position.z);
      const angle = Math.atan2(this.camera.position.z, this.camera.position.x) + clamped * 0.12;
      this.camera.position.x = Math.cos(angle) * r;
      this.camera.position.z = Math.sin(angle) * r;
    }
    this.controls.update();

    // River shimmer (skip wave bob in simplified mode)
    const waveY = this.simplifiedMode ? 0 : Math.sin(this.elapsed * 1.8) * 0.04;
    this.riverMesh.position.y = -0.68 + this.floodWaterOffset + waveY;

    // Tower crane sweep or manual crane rigging
    if (this.craneJibPivot) {
      if (this.craneManual) {
        this.craneJibPivot.rotation.y = THREE.MathUtils.lerp(
          this.craneJibPivot.rotation.y,
          this.craneTargetAngle,
          Math.min(1, clamped * 6.0)
        );
        this.craneRigGroup.position.x = THREE.MathUtils.lerp(
          this.craneRigGroup.position.x,
          this.craneTargetTrolley,
          Math.min(1, clamped * 6.0)
        );
        if (this.craneCableMesh) {
          const curDrop = this.craneCableMesh.scale.y;
          const nextDrop = THREE.MathUtils.lerp(curDrop, this.craneTargetHookDrop, Math.min(1, clamped * 6.5));
          this.craneCableMesh.scale.y = nextDrop;
          this.craneCableMesh.position.y = -nextDrop / 2;
          this.craneHookGroup.position.y = -nextDrop;
        }
      } else {
        this.craneJibPivot.rotation.y = Math.sin(this.elapsed * 0.42) * 0.72;
      }
    }

    // Machinery choreography synchronized with road construction stage OR Machinery specialty mode!
    const st = this.roadStage;
    if (this.machineryVisible) {
      const mOpts = this.machineryOpts;
      const active = mOpts.activeMachine ?? 'roller';
      const driveX = mOpts.driveX ?? 0.35;
      const driveZ = mOpts.driveZ ?? 0;
      const workX = 12.0 + driveX * 12.5;
      const workZ = driveZ * 1.6;
      const vib = mOpts.toolActive && !this.simplifiedMode ? Math.sin(this.elapsed * 26) * 0.03 : 0;

      if (this.rollerObj) {
        if (active === 'roller') {
          this.rollerObj.position.set(workX, 0.44 + Math.abs(vib), workZ);
          this.rollerObj.rotation.y = 0;
        } else {
          this.rollerObj.position.set(17.5, 0.3, -6.2);
          this.rollerObj.rotation.y = Math.PI;
        }
      }
      if (this.excavatorObj) {
        if (active === 'excavator') {
          this.excavatorObj.position.set(17.8, 0.25, -0.5);
          this.excavatorObj.rotation.y = -1.6 + (mOpts.toolActive ? Math.sin(this.elapsed * 1.8) * 0.45 : 0);
        } else {
          this.excavatorObj.position.set(14.5, 0.25, -5.6);
          this.excavatorObj.rotation.y = -2.2;
        }
      }
      if (this.dumpTruckObj) {
        if (active === 'truck') {
          this.dumpTruckObj.position.set(workX, 0.34, workZ);
          this.dumpTruckObj.rotation.y = 0;
        } else {
          this.dumpTruckObj.position.set(21.0, 0.3, -5.8);
          this.dumpTruckObj.rotation.y = Math.PI * 0.85;
        }
      }
      if (this.paverObj) {
        this.paverObj.visible = active === 'paver';
        if (active === 'paver') {
          this.paverObj.position.set(workX, 0.34, workZ);
          this.paverObj.rotation.y = 0;
        }
      }
      this.graderGroup.visible = active === 'grader';
      if (active === 'grader') {
        this.graderGroup.position.set(workX, 0.2, workZ);
      }

      if (mOpts.malfunction && !mOpts.repaired) {
        this.machineryAlarmBeaconMat.emissiveIntensity = 0.5 + Math.abs(Math.sin(this.elapsed * 7.5)) * 1.5;
      } else {
        this.machineryAlarmBeaconMat.emissiveIntensity = 0.8;
      }
      this.machineryCheckRings.forEach((r, idx) => {
        if (!r.visible) return;
        const baseX = active === 'roller' ? workX : 18.0;
        const baseZ = active === 'roller' ? workZ : 0.2;
        const offX = idx % 2 === 0 ? -1.3 : 1.3;
        const offZ = idx < 2 ? -1.0 : 1.0;
        r.position.set(baseX + offX, 0.48, baseZ + offZ);
        r.scale.setScalar(1 + Math.sin(this.elapsed * 4 + idx) * 0.08);
      });
    } else {
      if (this.excavatorObj) {
        if (st === 1) {
          this.excavatorObj.position.set(15.2, 0.25, -3.6);
          this.excavatorObj.rotation.y = -1.6 + Math.sin(this.elapsed * 1.4) * 0.42;
        } else {
          this.excavatorObj.position.set(14.5, 0.25, -5.6);
          this.excavatorObj.rotation.y = -2.2 + (this.simplifiedMode ? 0 : Math.sin(this.elapsed * 0.8) * 0.2);
        }
      }

      if (this.dumpTruckObj) {
        if (st === 2) {
          const cycle = (Math.sin(this.elapsed * 0.7) + 1) * 0.5;
          this.dumpTruckObj.position.set(12.5 + cycle * 9.5, 0.34, 0.35);
          this.dumpTruckObj.rotation.y = 0;
        } else if (st === 1 && this.roadAssignedMachines.includes('Самосвал')) {
          const cycle = (Math.sin(this.elapsed * 0.85) + 1) * 0.5;
          this.dumpTruckObj.position.set(13.0 + cycle * 8.0, 0.28, 1.8);
          this.dumpTruckObj.rotation.y = 0;
        } else {
          const deliver = this.economyStatus === 'overrun' ? 0 : Math.sin(this.elapsed * 0.6) * 1.6;
          this.dumpTruckObj.position.set(-16.5 + deliver, 0.3, 6.2);
          this.dumpTruckObj.rotation.y = 0.2;
        }
      }

      if (st === 4 && this.activeRoadMachine === 'none') {
        if (this.roadPaverProgress < 0.98) {
          this.roadPaverProgress = Math.min(0.98, this.roadPaverProgress + activeDt * 0.16);
        }
        const px = 15.2 + this.roadPaverProgress * 7.8;
        const len = Math.max(1.8, px - 1.0 - 9.0);
        this.eastAsphaltMesh.scale.x = len;
        this.eastAsphaltMesh.position.x = 9.0 + len / 2;
        if (this.paverObj) {
          this.paverObj.position.set(px, 0.34, 0);
          this.paverObj.rotation.y = 0;
        }
      }

      if (this.rollerObj) {
        if (this.activeRoadMachine === 'roller') {
          const rx = 13.5 + this.activeRoadMachineProgress * 11.5;
          this.rollerObj.position.set(rx, 0.44, 0.1);
          this.rollerObj.rotation.y = 0;
        } else if (st === 3 || st === 5) {
          const sweep = Math.sin(this.elapsed * 1.05);
          this.rollerObj.position.set(18.5 + sweep * 6.5, 0.44, st === 5 ? 0.2 : -0.2);
          this.rollerObj.rotation.y = Math.cos(this.elapsed * 1.05) >= 0 ? 0 : Math.PI;
        } else if (st === 1 && this.roadAssignedMachines.includes('Каток')) {
          this.rollerObj.position.set(20.0 + Math.sin(this.elapsed * 0.9) * 3.5, 0.3, 0);
          this.rollerObj.rotation.y = Math.PI;
        } else if (st === 6) {
          this.rollerObj.position.set(17.5, 0.3, -6.2);
          this.rollerObj.rotation.y = Math.PI;
        } else {
          this.rollerObj.position.set(19.5, 0.3, -5.8);
          this.rollerObj.rotation.y = Math.PI;
        }
      }
    }

    // Bridge Load Test Animation + dynamic elastic span deflection
    if (this.bridgeMode === 'loadtest') {
      if (this.bridgeTestingActive) {
        const t = (this.elapsed * 0.38) % 1;
        this.bridgeTestTrucks.forEach((tr, i) => {
          const offset = i === 0 ? -7 + t * 14 : 7 - t * 14;
          tr.position.x = offset;
        });
        if (this.bridgeScanBeam) {
          this.bridgeScanBeam.visible = true;
          this.bridgeScanBeam.position.x = -8.5 + t * 17;
        }
        const sag = -Math.sin(t * Math.PI) * this.bridgeDeflectionAmp;
        this.bridgeDeckGroup.position.y = sag;
        this.bridgeStyleGroup.position.y = sag * 0.65;
      } else {
        this.bridgeTestTrucks.forEach((tr, i) => {
          tr.position.x = i === 0 ? -4.5 : 3.5;
        });
        if (this.bridgeScanBeam) this.bridgeScanBeam.visible = false;
        this.bridgeDeckGroup.position.y = 0;
        this.bridgeStyleGroup.position.y = 0;
      }
    }

    // HQ Warning Beacon Pulse
    if (this.economyStatus === 'overrun') {
      this.hqBeaconMat.emissiveIntensity = 0.4 + Math.abs(Math.sin(this.elapsed * 6.0)) * 1.4;
    } else {
      this.hqBeaconMat.emissiveIntensity = 0.7;
    }

    // Quality Lab Press Piston & Laser Pulse
    if (this.qualityMode === 'lab' && this.labPressPiston) {
      this.labPressPiston.position.y = 1.56 + Math.sin(this.elapsed * 2.2) * 0.1;
    }
    if (this.qualityMode === 'geodesy' && this.qualityLaserBeam) {
      this.qualityLaserBeam.rotation.z = Math.sin(this.elapsed * 1.6) * 0.25;
    }
    if (this.qualityMode === 'acceptance') {
      const pulse = 1 + Math.sin(this.elapsed * 3.0) * 0.05;
      this.qualitySectorFrames.forEach((f) => f.scale.setScalar(pulse));
    }

    // Geodesy Error Ring & Prism gentle pulse
    if (this.geodesyVisible && this.geodesyErrorRing?.visible) {
      this.geodesyErrorRing.scale.setScalar(1 + Math.sin(this.elapsed * 5.0) * 0.14);
    }

    // Urban Traffic Signal cycling when simulation running
    if (this.urbanVisible && this.urbanSimRunning) {
      const cyc = this.elapsed % 6.0;
      const phase: 'ew_green' | 'ns_green' | 'ped_all' =
        cyc < 2.6 ? 'ew_green' : cyc < 4.8 ? 'ns_green' : 'ped_all';
      this.applyUrbanSignalColors(phase);
    }

    // Insurance Incident marker animation
    if (this.insuranceVisible && this.insuranceIncidentMarker?.visible) {
      this.insuranceIncidentMarker.children[1].rotation.y = this.elapsed * 2.5;
      this.insuranceIncidentMarker.children[0].scale.setScalar(1 + Math.sin(this.elapsed * 4.5) * 0.15);
    }

    // Workers gentle bobbing (disabled in simplified mode)
    if (!this.simplifiedMode) {
      this.workers.forEach((w, idx) => {
        w.position.y = 0.35 + Math.abs(Math.sin(this.elapsed * 2.2 + idx)) * 0.05;
      });
    }

    // Traffic cars driving smoothly along highway & bridge
    if (this.trafficEnabled) {
      for (const car of this.trafficCars) {
        car.x += car.dir * car.speed * activeDt;
        if (car.x > 34) car.x = -34;
        if (car.x < -34) car.x = 34;
        car.mesh.position.set(car.x, this.getRoadY(car.x), car.laneZ);
      }
    }

    // Pulsing 3D hotspots
    for (const h of this.hotspotMeshes.values()) {
      const s = 1 + Math.sin(this.elapsed * 4.5) * 0.14;
      h.ring.scale.setScalar(s);
      h.group.children[1].rotation.y = this.elapsed * 2.2;
      h.group.children[1].position.y = 1.3 + Math.sin(this.elapsed * 3.5) * 0.22;
    }

    // Placement Burst VFX animation
    for (const b of this.burstPool) {
      if (!b.active) continue;
      b.age += clamped;
      const p = b.age / b.duration;
      if (p >= 1) {
        b.active = false;
        b.group.visible = false;
        continue;
      }
      b.ring.scale.setScalar(0.35 + p * 2.3);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
      b.sparks.forEach((sp, idx) => {
        const a = (idx / b.sparks.length) * Math.PI * 2;
        const r = 0.3 + p * 1.9;
        sp.position.set(Math.cos(a) * r, 0.2 + Math.sin(p * Math.PI) * 1.2, Math.sin(a) * r);
        sp.scale.setScalar(1 - p * 0.7);
        (sp.material as THREE.MeshBasicMaterial).opacity = 1 - p;
      });
    }

    // Work dust/steam particles
    if (this.workParticlesActive && this.workParticles && !this.simplifiedMode) {
      const arr = this.workParticles.geometry.attributes.position.array as Float32Array;
      const baseX =
        this.activeRoadMachine === 'grader'
          ? this.graderGroup.position.x
          : this.activeRoadMachine === 'roller' && this.rollerObj
            ? this.rollerObj.position.x
            : (st === 4 || this.activeRoadMachine === 'paver') && this.paverObj
              ? this.paverObj.position.x - 1.2
              : 17.5;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += 1.6 * clamped;
        if (arr[i + 1] > 2.8) {
          arr[i] = baseX + (Math.random() - 0.5) * 2.6;
          arr[i + 1] = 0.4;
          arr[i + 2] = (Math.random() - 0.5) * 2.8;
        }
      }
      this.workParticles.geometry.attributes.position.needsUpdate = true;
    }

    // Rain animation
    if (this.rainActive && this.rainPoints && !this.simplifiedMode) {
      const arr = this.rainPoints.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 24 * clamped;
        if (arr[i + 1] < 0) arr[i + 1] = 26;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Confetti animation
    if (this.confettiActive && this.confettiPoints && !this.simplifiedMode) {
      const arr = this.confettiPoints.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += 2.2 * clamped;
        arr[i] += Math.sin(this.elapsed * 2 + i) * 0.6 * clamped;
        if (arr[i + 1] > 18) arr[i + 1] = 2;
      }
      this.confettiPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  public render(): void {
    if (this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  public handleResize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect?.height || window.innerHeight));
    const prevPortrait = this.isPortrait();
    const aspect = w / h;
    this.camera.aspect = aspect;

    const baseFov = 34;
    const refAspect = 1.25;
    if (aspect < refAspect) {
      const baseRad = THREE.MathUtils.degToRad(baseFov);
      const hFov = 2 * Math.atan(Math.tan(baseRad / 2) * refAspect);
      const adaptedV = 2 * Math.atan(Math.tan(hFov / 2) / Math.max(aspect, 0.44));
      this.camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(adaptedV), baseFov, 60);
    } else {
      this.camera.fov = baseFov;
    }

    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.simplifiedMode ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);

    if (prevPortrait !== this.isPortrait()) {
      this.focusCamera(this.lastPreset);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('orientationchange', this.resizeHandler);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this.resizeHandler);
    }
    this.resizeObserver?.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
