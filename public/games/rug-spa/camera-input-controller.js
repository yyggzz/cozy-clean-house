// =========================================================
// COZY CLEAN HOUSE — Auto-Fit Camera, Orbit/Pan/Pinch & Pointer Tool-Stroke Input Controller
//   - Left drag: Brush/Wash tool on rug (or Orbit in view mode / outside apron)
//   - Right drag / Middle drag / Shift+Left / Space+Left: Pan or Orbit
//   - Wheel / Two-finger pinch: Smooth zoom (0.65..14.5)
//   - Cached HUD chrome hover guard so moving toward toolbars releases 3D tool hover cleanly
// =========================================================

export const CAM_PRESETS = {
  front: { theta: 0.0,  phi: 0.64, radius: 6.15, autoFit: true,  look: [0, 0.05, 0] },
  top:   { theta: 0.0,  phi: 0.03, radius: 6.55, autoFit: true,  look: [0, 0.05, 0] },
  macro: { theta: 0.0,  phi: 0.88, radius: 2.35, autoFit: false, look: [0, 0.05, 0] },
  edge:  { theta: 0.56, phi: 1.08, radius: 1.08, autoFit: false, look: null }
};

export function createCameraInputController(ctx) {
  const {
    THREE,
    canvas,
    stageWrap,
    camera,
    RUGS,
    BRUSH_SIZE_MULTS,
    sharedUniforms,
    brushRuntime,
    washTools3D,
    asmrAudio,
    milestoneUI,
    getActiveRugIndex,
    getActiveRugThickness,
    getReliefMult,
    getEffectivePileTopY,
    getActiveTool,
    getBrushSizeKey,
    getActiveBrushRadius,
    isWashTool,
    getActiveNapSurface,
    getActiveWashSurface,
    getActiveAlphaSampler,
    setActiveToolVisShown,
    recomputeActiveWashStats,
    syncWashProgressUI,
    onNeedsFoam
  } = ctx;
  let lastNeedsFoamHintAt = 0;

  function computeFitRadius(rug, phi) {
    if (!rug) return 6.4;
    const halfV = Math.tan((camera.fov * Math.PI) / 360);
    const rawAspect = camera.aspect || 1.5;
    const isPortraitMobile = rawAspect < 0.85;
    const aspect = Math.max(0.38, rawAspect);
    const padW = rug.width + (rug.hasFringe ? 0.62 : 0.36);
    const padD = rug.depth + 0.36;
    const apparentH = padD * Math.max(0.45, Math.cos(phi)) + rug.thickness * 1.5;
    const rV = (apparentH * (isPortraitMobile ? 0.74 : 0.63)) / halfV;
    const rH = (padW * (isPortraitMobile ? 0.58 : 0.68)) / (halfV * aspect);
    return Math.max(5.8, Math.min(16.5, Math.max(rV, rH)));
  }

  const camState = {
    theta: CAM_PRESETS.front.theta,
    phi: CAM_PRESETS.front.phi,
    radius: CAM_PRESETS.front.radius,
    lookX: 0, lookY: 0.05, lookZ: 0,
    targetTheta: CAM_PRESETS.front.theta,
    targetPhi: CAM_PRESETS.front.phi,
    targetRadius: CAM_PRESETS.front.radius,
    targetLookX: 0, targetLookY: 0.05, targetLookZ: 0
  };

  const raycaster = new THREE.Raycaster();
  const ndcPointer = new THREE.Vector2();
  const rugHorizonPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const planeHitPt = new THREE.Vector3();

  function projectPointerToRugPlane(clientX, clientY) {
    const activeNapSurface = getActiveNapSurface();
    if (!activeNapSurface) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndcPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcPointer, camera);

    const pileTopY = getEffectivePileTopY(getActiveRugThickness(), 0.92);
    rugHorizonPlane.constant = -pileTopY;
    if (!raycaster.ray.intersectPlane(rugHorizonPlane, planeHitPt)) return null;

    const topW = activeNapSurface.state.widthWorld;
    const topD = activeNapSurface.state.depthWorld;
    const u = planeHitPt.x / topW + 0.5;
    const v = -planeHitPt.z / topD + 0.5;
    const brushR = getActiveBrushRadius();
    const activeTool = getActiveTool();

    // Generous outer apron so users can naturally start brushing/squeegeeing OUTSIDE any edge and sweep inward!
    const apronMargin = brushR + 0.95;
    const insideApron =
      Math.abs(planeHitPt.x) <= topW * 0.5 + apronMargin &&
      Math.abs(planeHitPt.z) <= topD * 0.5 + apronMargin;

    const isSpillTool = activeTool === 'foam' || activeTool === 'scrub' || activeTool === 'rinse' || activeTool === 'squeegee';
    const reachMult = isSpillTool ? 1.15 : 0.88;
    let overlapsRug =
      Math.abs(planeHitPt.x) <= topW * 0.5 + brushR * reachMult &&
      Math.abs(planeHitPt.z) <= topD * 0.5 + brushR * reachMult;

    const activeAlphaSampler = getActiveAlphaSampler();
    if (overlapsRug && activeAlphaSampler) {
      const probeSpan = isSpillTool ? 0.92 : 0.55;
      const ru = (brushR * probeSpan) / Math.max(0.1, topW);
      const rv = (brushR * probeSpan) / Math.max(0.1, topD);
      const probe = (pu, pv) =>
        pu >= 0 && pu <= 1 && pv >= 0 && pv <= 1 && activeAlphaSampler(pu, pv) >= 0.45;
      overlapsRug =
        probe(u, v) ||
        probe(u - ru, v) || probe(u + ru, v) ||
        probe(u, v - rv) || probe(u, v + rv);
    }

    return {
      x: planeHitPt.x,
      z: planeHitPt.z,
      u,
      v,
      insideApron,
      overlapsRug
    };
  }

  const HUD_HOVER_SELECTORS = [
    '.play-rack-card',
    '#playUvBtn',
    '#playResetWashBtn',
    '.play-top-right',
    '.play-brand-pill',
    '#playStatusHud',
    '.left-rail .rug-rail-box',
    '.rail-reopen-btn',
    '.studio-controls'
  ];
  const HUD_HOVER_ELEMENTS = HUD_HOVER_SELECTORS
    .map(sel => document.querySelector(sel))
    .filter(Boolean);

  let panModeToggle = false;
  let spaceHeld = false;
  let dragMode = null; // 'brush' | 'orbit' | 'pan' | null
  let lastX = 0;
  let lastY = 0;
  const activePointers = new Map();
  let lastPinchDist = 0;
  let lastPinchMid = null;

  function isPointerNearHudChrome(clientX, clientY, marginPx = 22) {
    if (milestoneUI.isAnyModalOpen()) {
      return true;
    }
    for (let i = 0; i < HUD_HOVER_ELEMENTS.length; i++) {
      const el = HUD_HOVER_ELEMENTS[i];
      if (el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (
        clientX >= r.left - marginPx &&
        clientX <= r.right + marginPx &&
        clientY >= r.top - marginPx &&
        clientY <= r.bottom + marginPx
      ) {
        return true;
      }
    }
    return false;
  }

  function releaseHoverForHud() {
    if (dragMode !== 'brush') {
      brushRuntime.hovering = false;
      setActiveToolVisShown(false);
      canvas.style.cursor = 'default';
    }
  }

  HUD_HOVER_ELEMENTS.forEach(el => {
    el.addEventListener('pointerenter', releaseHoverForHud);
  });

  function refreshCanvasCursor() {
    const activeTool = getActiveTool();
    if (panModeToggle || spaceHeld) {
      canvas.style.cursor = dragMode === 'pan' ? 'grabbing' : 'move';
    } else if (activeTool !== 'view' && (brushRuntime.hovering || dragMode === 'brush')) {
      canvas.style.cursor = 'none';
    } else {
      canvas.style.cursor = dragMode === 'orbit' ? 'grabbing' : 'default';
    }
  }

  function clearCamPresetHighlight() {
    document.querySelectorAll('[data-cam]').forEach(b => b.classList.remove('active'));
  }

  function panCameraByPixels(dx, dy) {
    const rug = RUGS[getActiveRugIndex()] || { width: 4.5, depth: 3.0 };
    const halfV = Math.tan((camera.fov * Math.PI) / 360);
    const viewH = Math.max(260, stageWrap.clientHeight);
    const worldPerPx = (2 * camState.radius * halfV) / viewH;

    const cosT = Math.cos(camState.theta);
    const sinT = Math.sin(camState.theta);
    const rightX = cosT, rightZ = -sinT;
    const fwdX = -sinT, fwdZ = -cosT;
    const tiltBoost = 1 / Math.max(0.42, Math.cos(camState.phi));

    camState.targetLookX += (-rightX * dx + fwdX * dy * Math.min(1.85, tiltBoost)) * worldPerPx;
    camState.targetLookZ += (-rightZ * dx + fwdZ * dy * Math.min(1.85, tiltBoost)) * worldPerPx;

    const maxX = rug.width * 0.68 + 0.5;
    const maxZ = rug.depth * 0.68 + 0.5;
    camState.targetLookX = Math.max(-maxX, Math.min(maxX, camState.targetLookX));
    camState.targetLookZ = Math.max(-maxZ, Math.min(maxZ, camState.targetLookZ));
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT') {
      spaceHeld = true;
      refreshCanvasCursor();
    }
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'Space') {
      spaceHeld = false;
      refreshCanvasCursor();
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (dragMode !== 'brush') {
      brushRuntime.hovering = false;
      setActiveToolVisShown(false);
      refreshCanvasCursor();
    }
  });

  window.addEventListener('blur', () => {
    activePointers.clear();
    dragMode = null;
    brushRuntime.hovering = false;
    brushRuntime.pressing = false;
    setActiveToolVisShown(false);
    asmrAudio.stopStroke();
    refreshCanvasCursor();
  });

  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      const activeTool = getActiveTool();
      const isInteractive = activeTool !== 'view';
      const wantPan = panModeToggle || spaceHeld || e.shiftKey || e.button === 1 || (!isInteractive && e.button === 2);
      const wantOrbitRight = isInteractive && e.button === 2 && !e.shiftKey;

      lastX = e.clientX;
      lastY = e.clientY;

      if (wantPan) {
        dragMode = 'pan';
      } else if (wantOrbitRight) {
        dragMode = 'orbit';
      } else if (isInteractive && e.button === 0) {
        const hit = projectPointerToRugPlane(e.clientX, e.clientY);
        if (hit && hit.insideApron) {
          dragMode = 'brush';
          asmrAudio.ensureContext();
          brushRuntime.hovering = true;
          brushRuntime.pressing = hit.overlapsRug;
          brushRuntime.worldX = hit.x;
          brushRuntime.worldZ = hit.z;
          brushRuntime.curUv = { u: hit.u, v: hit.v };
          brushRuntime.lastUv = { u: hit.u, v: hit.v };
          brushRuntime.lastWorld = { x: hit.x, z: hit.z };
          brushRuntime.lastTime = performance.now();
          sharedUniforms.uBrushPos.value.set(hit.x, hit.z);
          setActiveToolVisShown(true);

          // Instant click spray/suction burst for vacuum / foam / scrub / rinse / dryer!
          const activeWashSurface = getActiveWashSurface();
          if (hit.overlapsRug && isWashTool(activeTool) && activeWashSurface && activeTool !== 'squeegee') {
            const sizeMult = BRUSH_SIZE_MULTS[getBrushSizeKey()] || 1.0;
            activeWashSurface.applyTool(hit.u, hit.v, hit.u, hit.v, activeTool, sizeMult, 0.025);
            recomputeActiveWashStats();
            syncWashProgressUI(true);
          }
        } else {
          dragMode = 'orbit';
        }
      } else {
        dragMode = 'orbit';
      }
      refreshCanvasCursor();
    } else if (activePointers.size === 2) {
      if (dragMode === 'brush') {
        brushRuntime.pressing = false;
        asmrAudio.stopStroke();
      }
      dragMode = null;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      lastPinchMid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
    }
  });

  canvas.addEventListener('pointermove', e => {
    const activeTool = getActiveTool();
    // Hover tracking: show 3D tool & hide OS cursor ONLY while actually over the rug and away from HUD toolbars!
    if (activeTool !== 'view' && activePointers.size === 0 && !panModeToggle && !spaceHeld) {
      const hit = projectPointerToRugPlane(e.clientX, e.clientY);
      const nearHud = isPointerNearHudChrome(e.clientX, e.clientY);
      if (hit && hit.overlapsRug && !nearHud) {
        brushRuntime.hovering = true;
        brushRuntime.worldX = hit.x;
        brushRuntime.worldZ = hit.z;
        brushRuntime.curUv = { u: hit.u, v: hit.v };
        setActiveToolVisShown(true);
      } else {
        brushRuntime.hovering = false;
        setActiveToolVisShown(false);
      }
      refreshCanvasCursor();
      return;
    }

    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1 && dragMode === 'brush') {
      const hit = projectPointerToRugPlane(e.clientX, e.clientY);
      const activeNapSurface = getActiveNapSurface();
      if (hit && activeNapSurface) {
        brushRuntime.hovering = true;
        brushRuntime.pressing = hit.overlapsRug;
        brushRuntime.worldX = hit.x;
        brushRuntime.worldZ = hit.z;
        brushRuntime.curUv = { u: hit.u, v: hit.v };
        sharedUniforms.uBrushPos.value.set(hit.x, hit.z);
        setActiveToolVisShown(true);

        const now = performance.now();
        const dtSec = Math.max(0.004, (now - (brushRuntime.lastTime || now)) / 1000);
        const sizeMult = BRUSH_SIZE_MULTS[getBrushSizeKey()] || 1.0;

        if (brushRuntime.lastUv && brushRuntime.lastWorld) {
          const vx = hit.x - brushRuntime.lastWorld.x;
          const vz = hit.z - brushRuntime.lastWorld.z;
          const movedW = Math.hypot(vx, vz);

          if (movedW > 0.0025) {
            const dirX = vx / movedW;
            const dirZ = vz / movedW;
            brushRuntime.lastDirX = dirX;
            brushRuntime.lastDirZ = dirZ;
            if (movedW > 0.010) {
              brushRuntime.targetYaw = Math.atan2(vx, vz);
            }
            // Low-pass smoothed displacement for rock-steady grooming tool orientation (eliminates jitter & back-and-forth spinning)
            brushRuntime.smoothDx = (brushRuntime.smoothDx || 0) * 0.68 + vx;
            brushRuntime.smoothDz = (brushRuntime.smoothDz || 0) * 0.68 + vz;
            if (Math.hypot(brushRuntime.smoothDx, brushRuntime.smoothDz) > 0.032) {
              brushRuntime.targetGroomYaw = Math.atan2(brushRuntime.smoothDx, brushRuntime.smoothDz);
            }
            const speed = movedW / dtSec;
            brushRuntime.targetTilt = hit.overlapsRug ? Math.min(0.24, speed * 0.04) : 0.06;

            if (hit.overlapsRug) {
              const rug = RUGS[getActiveRugIndex()];
              const panX = rug ? hit.x / Math.max(0.8, rug.width * 0.5) : 0;
              const activeWashSurface = getActiveWashSurface();

              if (isWashTool(activeTool) && activeWashSurface) {
                const res = activeWashSurface.applyTool(
                  brushRuntime.lastUv.u,
                  brushRuntime.lastUv.v,
                  hit.u,
                  hit.v,
                  activeTool,
                  sizeMult,
                  dtSec
                );
                // Squeegee, vacuum, and warm blow-dryer all visibly groom/fluff the carpet pile!
                if (activeTool === 'squeegee' || activeTool === 'vacuum' || activeTool === 'dryer') {
                  activeNapSurface.stampStroke(
                    brushRuntime.lastUv.u,
                    brushRuntime.lastUv.v,
                    hit.u,
                    hit.v,
                    'palm',
                    sizeMult * (activeTool === 'vacuum' ? 1.04 : (activeTool === 'dryer' ? 0.96 : 0.88)),
                    activeTool === 'dryer' ? 0.42 : (activeTool === 'vacuum' ? 0.92 : 0.75)
                  );
                }
                const pileY = 0.004 + getActiveRugThickness() * getReliefMult();
                if (activeTool === 'squeegee') {
                  const surge = Math.min(1.0, res.pushedAmount * 4.5);
                  const dirtyRatio = res.pushedAmount > 0.001 ? Math.min(1.0, res.dirtyLoad / Math.max(0.02, res.pushedAmount)) : 0;
                  washTools3D.setSqueegeeWave(surge, dirtyRatio);
                  if (res.pushedAmount > 0.0015) {
                    washTools3D.spawnParticles('squeegee', hit.x, pileY, hit.z, dirX, dirZ, surge > 0.25 ? 4 : 2);
                  }
                } else if (activeTool === 'dryer') {
                  if (res.pushedAmount > 0.0008) {
                    washTools3D.spawnParticles('steam', hit.x, pileY, hit.z, dirX, dirZ, 3);
                  } else {
                    washTools3D.spawnParticles('dryer', hit.x, pileY, hit.z, dirX, dirZ, 1);
                  }
                } else if (res.needsFoam) {
                  if (res.pushedAmount > 0.0006) {
                    washTools3D.spawnParticles('vacuum', hit.x, pileY, hit.z, dirX, dirZ, 1);
                  }
                  if (typeof onNeedsFoam === 'function') {
                    const nowMs = performance.now();
                    if (nowMs - lastNeedsFoamHintAt > 5000) {
                      lastNeedsFoamHintAt = nowMs;
                      onNeedsFoam();
                    }
                  }
                } else if (res.needsSoap) {
                  washTools3D.spawnParticles('rinse', hit.x, pileY, hit.z, dirX, dirZ, 1);
                } else if (activeTool === 'vacuum' && res.wetFoamLoad > 0.025) {
                  washTools3D.spawnParticles('foam', hit.x, pileY, hit.z, -dirX, -dirZ, 1);
                } else {
                  washTools3D.spawnParticles(activeTool, hit.x, pileY, hit.z, dirX, dirZ, activeTool === 'rinse' ? 4 : 2);
                }
                asmrAudio.updateWashTool({
                  toolKey: activeTool,
                  speed,
                  intensity: Math.max(res.pushedAmount * 4.5, res.dirtyLoad),
                  wetLoad: Math.min(1.0, (res.wetFoamLoad || 0) * 4.2),
                  panX
                });
              } else {
                activeNapSurface.stampStroke(
                  brushRuntime.lastUv.u,
                  brushRuntime.lastUv.v,
                  hit.u,
                  hit.v,
                  activeTool,
                  sizeMult,
                  1.0
                );
                asmrAudio.updateStroke({
                  speed,
                  matType: rug?.matType ?? 0,
                  toolKey: activeTool,
                  panX
                });
              }
            } else {
              asmrAudio.stopStroke();
            }
          }
        }
        brushRuntime.lastUv = { u: hit.u, v: hit.v };
        brushRuntime.lastWorld = { x: hit.x, z: hit.z };
        brushRuntime.lastTime = now;
      }
      return;
    }

    if (activePointers.size === 1 && dragMode) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (dragMode === 'pan') {
        panCameraByPixels(dx, dy);
      } else if (dragMode === 'orbit') {
        camState.targetTheta -= dx * 0.0065;
        camState.targetPhi = Math.max(0.03, Math.min(1.36, camState.targetPhi - dy * 0.0055));
      }
      clearCamPresetHighlight();
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
      if (lastPinchDist > 0) {
        camState.targetRadius = Math.max(0.65, Math.min(17.5, camState.targetRadius * (lastPinchDist / dist)));
      }
      if (lastPinchMid) {
        panCameraByPixels(mid.x - lastPinchMid.x, mid.y - lastPinchMid.y);
      }
      lastPinchDist = dist;
      lastPinchMid = mid;
      clearCamPresetHighlight();
    }
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) { lastPinchDist = 0; lastPinchMid = null; }
    if (activePointers.size === 0) {
      if (dragMode === 'brush') {
        brushRuntime.pressing = false;
        brushRuntime.lastUv = null;
        brushRuntime.lastWorld = null;
        brushRuntime.smoothDx = 0;
        brushRuntime.smoothDz = 0;
        brushRuntime.targetTilt = 0;
        asmrAudio.stopStroke();
      }
      dragMode = null;
      const isTouchPointer = e?.pointerType === 'touch';
      if (!isTouchPointer && typeof e?.clientX === 'number' && typeof e?.clientY === 'number') {
        const hit = projectPointerToRugPlane(e.clientX, e.clientY);
        const keepTool = Boolean(hit && hit.overlapsRug && !isPointerNearHudChrome(e.clientX, e.clientY));
        brushRuntime.hovering = keepTool;
        setActiveToolVisShown(keepTool);
      } else {
        brushRuntime.hovering = false;
        setActiveToolVisShown(false);
      }
      refreshCanvasCursor();
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    camState.targetRadius = Math.max(0.65, Math.min(17.5, camState.targetRadius + e.deltaY * 0.0032));
    clearCamPresetHighlight();
  }, { passive: false });

  return {
    camState,
    computeFitRadius,
    clearCamPresetHighlight,
    refreshCanvasCursor,
    getDragMode: () => dragMode,
    clearDragMode: () => { dragMode = null; },
    isPanMode: () => panModeToggle,
    setPanModeToggle: val => { panModeToggle = Boolean(val); }
  };
}
