(function (root) {
  'use strict';

  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const safeCall = (fn, fallback = null) => {
    try { return typeof fn === 'function' ? fn() : fallback; }
    catch (_) { return fallback; }
  };
  const round = (value, digits = 3) => finite(value) ? Number(value.toFixed(digits)) : null;

  function readPosition(node) {
    if (!node) return null;
    const position = safeCall(() => node.getAbsolutePosition ? node.getAbsolutePosition() : node.position);
    if (!position) return null;
    return {
      x: round(position.x, 3),
      y: round(position.y, 3),
      z: round(position.z, 3)
    };
  }

  function skinnedVertexWorldBounds(mesh) {
    const safeVertices = kind => safeCall(() => mesh.getVerticesData(kind));
    const positions = safeCall(() => typeof mesh.setPositionsForCPUSkinning === 'function'
      ? mesh.setPositionsForCPUSkinning() : null) || safeVertices('position');
    const indices = safeVertices('matricesIndices'), weights = safeVertices('matricesWeights');
    const needsExtras = Number(mesh.numBoneInfluencers) > 4;
    const extraIndices = needsExtras ? safeVertices('matricesIndicesExtra') : null;
    const extraWeights = needsExtras ? safeVertices('matricesWeightsExtra') : null;
    const skeleton = mesh.skeleton;
    // Empty glTF skin-root/attachment nodes can reference the skeleton but contain no geometry.
    if (!positions || positions.length < 3) return null;
    if (!indices || !weights || !skeleton || typeof skeleton.getTransformMatrices !== 'function' ||
        (needsExtras && (!extraIndices || !extraWeights))) return null;
    safeCall(() => typeof skeleton.prepare === 'function' ? skeleton.prepare(true) : null);
    const bones = safeCall(() => skeleton.getTransformMatrices(mesh));
    const world = safeCall(() => typeof mesh.getWorldMatrix === 'function' ? mesh.getWorldMatrix() : null);
    const wm = world && world.m;
    if (!bones || bones.length < 16 || !wm || wm.length < 16) return null;
    const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
    const influences = needsExtras ? 8 : 4;
    for (let p = 0, vertex = 0; p + 2 < positions.length; p += 3, vertex++) {
      const x = Number(positions[p]), y = Number(positions[p + 1]), z = Number(positions[p + 2]);
      if (![x, y, z].every(finite)) return null;
      let sx = 0, sy = 0, sz = 0, sw = 0, active = 0, weightSum = 0;
      for (let slot = 0; slot < influences; slot++) {
        const jointData = slot < 4 ? indices : extraIndices, weightData = slot < 4 ? weights : extraWeights;
        const at = vertex * 4 + (slot % 4);
        const rawWeight = weightData && weightData[at] != null ? Number(weightData[at]) : 0;
        if (!finite(rawWeight) || rawWeight < 0) return null;
        if (rawWeight === 0) continue;
        const weight = rawWeight; weightSum += weight;
        const joint = Math.floor(Number(jointData && jointData[at])), offset = joint * 16;
        if (!finite(joint) || joint < 0 || offset + 15 >= bones.length) return null;
        sx += weight * (bones[offset] * x + bones[offset + 4] * y + bones[offset + 8] * z + bones[offset + 12]);
        sy += weight * (bones[offset + 1] * x + bones[offset + 5] * y + bones[offset + 9] * z + bones[offset + 13]);
        sz += weight * (bones[offset + 2] * x + bones[offset + 6] * y + bones[offset + 10] * z + bones[offset + 14]);
        sw += weight * (bones[offset + 3] * x + bones[offset + 7] * y + bones[offset + 11] * z + bones[offset + 15]);
        active++;
      }
      if (!active || !finite(weightSum) || Math.abs(weightSum - 1) > 0.015) return null;
      if (!finite(sw) || Math.abs(sw - 1) > 0.015) return null;
      const px = sx, py = sy, pz = sz;
      const worldW = wm[3] * px + wm[7] * py + wm[11] * pz + wm[15];
      const invW = finite(worldW) && Math.abs(worldW) > 1e-10 ? 1 / worldW : 1;
      const point = {
        x: (wm[0] * px + wm[4] * py + wm[8] * pz + wm[12]) * invW,
        y: (wm[1] * px + wm[5] * py + wm[9] * pz + wm[13]) * invW,
        z: (wm[2] * px + wm[6] * py + wm[10] * pz + wm[14]) * invW
      };
      if (![point.x, point.y, point.z].every(finite)) return null;
      min.x = Math.min(min.x, point.x); min.y = Math.min(min.y, point.y); min.z = Math.min(min.z, point.z);
      max.x = Math.max(max.x, point.x); max.y = Math.max(max.y, point.y); max.z = Math.max(max.z, point.z);
    }
    if (!finite(min.x) || !finite(max.x)) return null;
    return { min, max };
  }

  function readBounds(mesh) {
    try {
      const ancestors = [];
      for (let parent = mesh && mesh.parent; parent; parent = parent.parent) ancestors.unshift(parent);
      ancestors.forEach(parent => safeCall(() => typeof parent.computeWorldMatrix === 'function' ? parent.computeWorldMatrix(true) : null));
      if (typeof mesh.computeWorldMatrix === 'function') mesh.computeWorldMatrix(true);
      const skinIndices = safeCall(() => typeof mesh.getVerticesData === 'function' ? mesh.getVerticesData('matricesIndices') : null);
      const skinWeights = safeCall(() => typeof mesh.getVerticesData === 'function' ? mesh.getVerticesData('matricesWeights') : null);
      const isSkinned = !!(mesh && mesh.skeleton && Number(mesh.numBoneInfluencers) > 0 && skinIndices && skinWeights);
      const info = typeof mesh.getBoundingInfo === 'function' ? mesh.getBoundingInfo() : null;
      const box = info && info.boundingBox;
      let bounds = null;
      let basis = 'babylon-world';
      if (isSkinned) {
        bounds = skinnedVertexWorldBounds(mesh);
        basis = 'skinned-vertex-world';
      } else if (box && box.minimumWorld && box.maximumWorld) {
        bounds = { min: box.minimumWorld, max: box.maximumWorld };
      }
      const min = bounds && bounds.min, max = bounds && bounds.max;
      if (!min || !max) return { available: false, min: null, max: null, size: null, finite: null, basis };
      const values = [min.x, min.y, min.z, max.x, max.y, max.z];
      const valid = values.every(finite);
      if (!valid) return { available: true, min: null, max: null, size: null, finite: false, basis };
      return {
        available: true,
        min: { x: round(min.x, 3), y: round(min.y, 3), z: round(min.z, 3) },
        max: { x: round(max.x, 3), y: round(max.y, 3), z: round(max.z, 3) },
        size: { x: round(max.x - min.x), y: round(max.y - min.y), z: round(max.z - min.z) },
        finite: true,
        basis
      };
    } catch (error) {
      return { available: false, min: null, max: null, size: null, finite: null, error: String(error && error.message || error) };
    }
  }

  function actorRecord(actor, role) {
    const candidate = actor && (actor.parts && actor.parts.root || actor.root || actor.actor || actor);
    if (!candidate || typeof candidate !== 'object') return null;
    const position = readPosition(candidate);
    const isWildlife = role === 'wildlife';
    const isBird = role === 'ambient-bird';
    const isAnimatedFauna = isWildlife || isBird;
    const childMeshes = isAnimatedFauna ? (safeCall(() => candidate.getChildMeshes ? candidate.getChildMeshes(false) : [], []) || []) : [];
    const groups = isAnimatedFauna && Array.isArray(actor.groups) ? actor.groups.slice() : [];
    const flightGroup = isBird ? actor.flightRig && actor.flightRig.animationGroup || null : null;
    if (flightGroup && !groups.includes(flightGroup)) groups.push(flightGroup);
    const skeletons = isAnimatedFauna ? Array.from(new Set(childMeshes.map(mesh => mesh && mesh.skeleton).filter(Boolean))) : [];
    const groupRows = groups.map(group => ({
      name: String(group && group.name || 'unnamed-animation'),
      playing: !!(group && group.isPlaying),
      targetedAnimations: Array.isArray(group && group.targetedAnimations) ? group.targetedAnimations.length : 0,
      from: finite(group && group.from) ? round(group.from, 3) : null,
      to: finite(group && group.to) ? round(group.to, 3) : null,
      speedRatio: finite(group && group.speedRatio) ? round(group.speedRatio, 3) : null
    }));
    const meshBounds = childMeshes.map(mesh => ({ mesh, bounds: readBounds(mesh) }));
    const validBounds = meshBounds.map(row => row.bounds).filter(bounds => bounds && bounds.finite === true && bounds.min && bounds.max);
    let aggregateBounds = null;
    if (validBounds.length) {
      const min = { x:Math.min(...validBounds.map(row=>row.min.x)), y:Math.min(...validBounds.map(row=>row.min.y)), z:Math.min(...validBounds.map(row=>row.min.z)) };
      const max = { x:Math.max(...validBounds.map(row=>row.max.x)), y:Math.max(...validBounds.map(row=>row.max.y)), z:Math.max(...validBounds.map(row=>row.max.z)) };
      aggregateBounds = { min:{x:round(min.x),y:round(min.y),z:round(min.z)}, max:{x:round(max.x),y:round(max.y),z:round(max.z)},
        size:{x:round(max.x-min.x),y:round(max.y-min.y),z:round(max.z-min.z)}, measuredMeshes:validBounds.length };
    }
    const liveTextures = new Set();
    if (isAnimatedFauna) for (const mesh of childMeshes) {
      const materials = Array.isArray(mesh && mesh.material) ? mesh.material : [mesh && mesh.material];
      for (const material of materials) {
        const active = safeCall(() => material && typeof material.getActiveTextures === 'function' ? material.getActiveTextures() : [], []);
        for (const texture of Array.isArray(active) ? active : []) if (texture) liveTextures.add(texture);
      }
    }
    const textureRows = Array.from(liveTextures).map(texture => ({
      name:String(texture && (texture.name || texture.url) || 'unnamed-texture'),
      ready:safeCall(() => typeof texture.isReady === 'function' ? texture.isReady() : null, null),
      size:safeCall(() => { const size=typeof texture.getSize==='function'?texture.getSize():null; return size?{width:finite(size.width)?size.width:null,height:finite(size.height)?size.height:null}:null; }, null)
    }));
    const stored = isWildlife && actor.textureReadiness && typeof actor.textureReadiness === 'object' ? actor.textureReadiness : {};
    const readyCount = textureRows.filter(row=>row.ready===true).length;
    const pendingCount = textureRows.filter(row=>row.ready===false).length;
    const unknownCount = textureRows.filter(row=>row.ready===null).length;
    const hasLiveTextures = textureRows.length > 0;
    const textureReadiness = isAnimatedFauna ? {
      count:hasLiveTextures?textureRows.length:(finite(stored.count)?stored.count:null),
      ready:hasLiveTextures?readyCount:(finite(stored.ready)?stored.ready:null),
      pending:hasLiveTextures?pendingCount:(finite(stored.pending)?stored.pending:null),
      unknown:hasLiveTextures?unknownCount:null,
      waitedMs:finite(stored.waitedMs)?round(stored.waitedMs,1):null,
      complete:hasLiveTextures?pendingCount===0&&unknownCount===0:(finite(stored.count)?true:null),
      items:textureRows.slice(0,80)
    } : null;
    const activeAnimation = isWildlife && actor.activeAnimation
      ? String(actor.activeAnimation.name || actor.activeAnimation.id || actor.activeAnimation)
      : (isBird && flightGroup ? String(flightGroup.name || 'Seagull_Flight_Loop') : null);
    const visibleMeshes = childMeshes.filter(mesh=>mesh&&mesh.isVisible!==false&&(!mesh.isEnabled||mesh.isEnabled()));
    const skinnedMeshes = childMeshes.filter(mesh=>mesh&&mesh.skeleton);
    const hasSkinnedMeshFrustumProtection=skinnedMeshes.length>0&&skinnedMeshes.every(mesh=>mesh.alwaysSelectAsActiveMesh===true);
    const totalBoneCount = skeletons.reduce((sum,skeleton)=>sum+(Array.isArray(skeleton.bones)?skeleton.bones.length:0),0);
    const size = aggregateBounds && aggregateBounds.size;
    const maxExtent = size ? Math.max(size.x,size.y,size.z) : null;
    const flightRigSource = isBird ? actor.flightRig || null : null;
    const flightPartNames = ['leftWing','rightWing','tail','head','neck','leftHindUpLeg','rightHindUpLeg','leftHindLeg','rightHindLeg'];
    const flightParts = flightRigSource ? Object.fromEntries(flightPartNames.map(name => [name,!!(flightRigSource[name] && flightRigSource[name].node)])) : {};
    const flightPartCount = Object.values(flightParts).filter(Boolean).length;
    const flightTargetCount = Array.isArray(flightGroup && flightGroup.targetedAnimations) ? flightGroup.targetedAnimations.length : 0;
    const flightRig = isBird ? {
      present:!!flightRigSource, parts:flightParts, partCount:flightPartCount, expectedPartCount:flightPartNames.length,
      complete:!!flightRigSource && flightPartCount===flightPartNames.length && !!flightGroup && flightTargetCount>0,
      animationGroupName:flightGroup?String(flightGroup.name||'Seagull_Flight_Loop'):null,
      animationPlaying:!!(flightGroup&&flightGroup.isPlaying),
      targetedAnimations:flightTargetCount,
      speedRatio:finite(flightGroup&&flightGroup.speedRatio)?round(flightGroup.speedRatio,3):null
    } : null;
    const result = {
      role, name:String(candidate.name||actor.name||role), position,
      alive:actor.alive===undefined?null:actor.alive===true,
      faction:actor.faction==null?null:String(actor.faction),
      recruited:actor.recruited===true,
      enabled:safeCall(()=>typeof candidate.isEnabled==='function'?candidate.isEnabled():candidate.isVisible!==false,null),
      finitePosition:!!position&&finite(position.x)&&finite(position.y)&&finite(position.z)
    };
    if (isAnimatedFauna) {
      result.kind = isBird ? 'gull' : (actor.kind==null?null:String(actor.kind));
      result.activeMode = isBird ? 'flight' : (actor.activeMode==null?null:String(actor.activeMode));
      result.activeAnimation = activeAnimation;
      result.meshCount=childMeshes.length;
      result.visibleMeshCount=visibleMeshes.length;
      result.skinnedMeshCount=skinnedMeshes.length;
      result.totalVertices=childMeshes.reduce((sum,mesh)=>sum+(safeCall(()=>mesh.getTotalVertices&&mesh.getTotalVertices(),0)||0),0);
      result.totalIndices=childMeshes.reduce((sum,mesh)=>sum+(safeCall(()=>mesh.getTotalIndices&&mesh.getTotalIndices(),0)||0),0);
      result.bounds=aggregateBounds;
      result.maxExtentMeters=finite(maxExtent)?round(maxExtent,3):null;
      result.skeletons=skeletons.map(skeleton=>({name:String(skeleton.name||'unnamed-skeleton'),boneCount:Array.isArray(skeleton.bones)?skeleton.bones.length:null}));
      result.totalBones=totalBoneCount;
      result.animationGroups=groupRows;
      result.animationGroupCount=groupRows.length;
      result.playingAnimationGroups=groupRows.filter(group=>group.playing).length;
      result.textureReadiness=textureReadiness;
      if (isBird) result.flightRig=flightRig;
      if (isWildlife) {
        result.groundOffset=finite(actor.groundOffset)?round(actor.groundOffset,3):null;
        result.heading=finite(actor.heading)?round(actor.heading,3):null;
        result.homeIslandIndex=finite(actor.homeIslandIndex)?actor.homeIslandIndex:null;
      }
      // A live wing pose can extend the bird's world AABB slightly beyond its sampled flight envelope.
      // Keep a 1.40 m ceiling for motion tolerance while still rejecting oversized outliers.
      result.visualIntegrity={
        hasMeshes:childMeshes.length>0,hasSkinnedMesh:skinnedMeshes.length>0,hasSkinnedMeshFrustumProtection,
        hasSkeleton:skeletons.length>0&&totalBoneCount>=12,
        hasFlightRig:isBird?!!(flightRig&&flightRig.complete):null,
        hasFinitePosition:!!position&&[position.x,position.y,position.z].every(finite),
        hasVisibleGeometry:visibleMeshes.length>0,hasFiniteBounds:!!aggregateBounds,
        plausibleBounds:isBird?!!size&&size.y>=.08&&maxExtent>=.1&&maxExtent<=1.4:!!size&&size.y>=.2&&maxExtent<=8
      };
      result.meshes=meshBounds.slice(0,80).map(({mesh,bounds})=>({
        name:String(mesh.name||mesh.id||'unnamed-mesh'),
        enabled:safeCall(()=>typeof mesh.isEnabled==='function'?mesh.isEnabled():mesh.isVisible!==false,null),
        visible:mesh.isVisible!==false,worldPosition:readPosition(mesh),
        bounds:bounds&&bounds.finite?bounds:null,
        vertices:safeCall(()=>mesh.getTotalVertices&&mesh.getTotalVertices(),null),
        indices:safeCall(()=>mesh.getTotalIndices&&mesh.getTotalIndices(),null),
        skeleton:mesh.skeleton?String(mesh.skeleton.name||'unnamed-skeleton'):null,
        alwaysSelectAsActiveMesh:mesh.alwaysSelectAsActiveMesh===true,
        material:mesh.material?String(mesh.material.name||'unnamed-material'):null
      }));
    }
    return result;
  }

  function mapActors(values, role, limit) {
    const source = Array.isArray(values) ? values : [];
    return {
      count: source.length,
      returned: source.slice(0, limit).map(actor => actorRecord(actor, role)).filter(Boolean),
      truncated: Math.max(0, source.length - limit)
    };
  }

  function mapStructureAudit(audit) {
    if (!audit || typeof audit !== 'object') return null;
    const fields = [
      'safe', 'status', 'reason', 'name', 'kind', 'island', 'islandIndex',
      'x', 'z', 'rootY', 'centerGroundY', 'footingY', 'anchorErrorMeters',
      'minimumFootingGroundY', 'minimumDryGroundY', 'minimumDryClearanceMeters',
      'maximumFootprintReliefMeters', 'dryLandMarginMeters', 'islandRadiusRatio',
      'footprintRadiusMeters', 'enabled', 'distanceToCameraMeters',
      'visibilityLimitMeters', 'lastAction'
    ];
    const structures = (Array.isArray(audit.structures) ? audit.structures : []).map(row => {
      const result = {};
      for (const field of fields) {
        if (row && row[field] !== undefined) result[field] = row[field];
      }
      return result;
    });
    return {
      schema: audit.schema == null ? null : audit.schema,
      total: finite(audit.total) ? audit.total : structures.length,
      groundedCount: finite(audit.groundedCount) ? audit.groundedCount : null,
      unsafeCount: finite(audit.unsafeCount) ? audit.unsafeCount : null,
      unsafeVisibleBeforeRepair: finite(audit.unsafeVisibleBeforeRepair) ? audit.unsafeVisibleBeforeRepair : null,
      visibleInvalidAfterRepair: finite(audit.visibleInvalidAfterRepair) ? audit.visibleInvalidAfterRepair : null,
      hiddenUnsafe: finite(audit.hiddenUnsafe) ? audit.hiddenUnsafe : null,
      hiddenByDistance: finite(audit.hiddenByDistance) ? audit.hiddenByDistance : null,
      repaired: finite(audit.repaired) ? audit.repaired : null,
      untrackedRootCount: finite(audit.untrackedRootCount) ? audit.untrackedRootCount : null,
      untrackedRoots: Array.isArray(audit.untrackedRoots) ? audit.untrackedRoots.slice(0, 100) : [],
      structures
    };
  }

  function capture(context = {}, options = {}) {
    const scene = context.scene;
    if (!scene || !Array.isArray(scene.meshes)) {
      throw new Error('Babylon scene is not available for world inspection.');
    }
    const maxMeshes = Math.max(100, Math.min(10000, Math.floor(Number(options.maxMeshes) || scene.meshes.length)));
    const maxActors = Math.max(20, Math.min(500, Math.floor(Number(options.maxActors) || 180)));
    const includeMeshes = options.includeMeshes !== false;
    const allMeshes = scene.meshes;
    const selectedMeshes = includeMeshes ? allMeshes.slice(0, maxMeshes) : [];
    const meshRows = selectedMeshes.map(mesh => {
      const position = readPosition(mesh);
      const rotation = mesh.rotationQuaternion
        ? { quaternion: safeCall(() => ({
            x: round(mesh.rotationQuaternion.x), y: round(mesh.rotationQuaternion.y),
            z: round(mesh.rotationQuaternion.z), w: round(mesh.rotationQuaternion.w)
          })) }
        : {
            x: round(mesh.rotation && mesh.rotation.x),
            y: round(mesh.rotation && mesh.rotation.y),
            z: round(mesh.rotation && mesh.rotation.z)
          };
      const scaling = mesh.scaling ? {
        x: round(mesh.scaling.x), y: round(mesh.scaling.y), z: round(mesh.scaling.z)
      } : null;
      const bounds = readBounds(mesh);
      const vertices = safeCall(() => typeof mesh.getTotalVertices === 'function' ? mesh.getTotalVertices() : null);
      const indices = safeCall(() => typeof mesh.getTotalIndices === 'function' ? mesh.getTotalIndices() : null);
      const enabled = safeCall(() => typeof mesh.isEnabled === 'function' ? mesh.isEnabled() : mesh.isVisible !== false, null);
      return {
        uniqueId: finite(mesh.uniqueId) ? mesh.uniqueId : null,
        name: String(mesh.name || mesh.id || 'unnamed-mesh'),
        id: mesh.id == null ? null : String(mesh.id),
        parent: mesh.parent ? String(mesh.parent.name || mesh.parent.id || 'unnamed-parent') : null,
        position,
        rotation,
        scaling,
        bounds,
        vertices: finite(vertices) ? vertices : null,
        indices: finite(indices) ? indices : null,
        enabled,
        visible: mesh.isVisible !== false,
        visibility: finite(mesh.visibility) ? mesh.visibility : null,
        checkCollisions: mesh.checkCollisions === true,
        material: mesh.material ? String(mesh.material.name || 'unnamed-material') : null,
        skeleton: mesh.skeleton ? {
          name: String(mesh.skeleton.name || 'unnamed-skeleton'),
          bones: Array.isArray(mesh.skeleton.bones) ? mesh.skeleton.bones.length : null
        } : null
      };
    });

    const textures = Array.isArray(scene.textures) ? scene.textures : [];
    const textureRows = textures.slice(0, 1000).map(texture => ({
      name: String(texture && (texture.name || texture.url) || 'unnamed-texture'),
      ready: safeCall(() => typeof texture.isReady === 'function' ? texture.isReady() : null, null),
      width: safeCall(() => {
        const size = typeof texture.getSize === 'function' ? texture.getSize() : null;
        return size && finite(size.width) ? size.width : null;
      }),
      height: safeCall(() => {
        const size = typeof texture.getSize === 'function' ? texture.getSize() : null;
        return size && finite(size.height) ? size.height : null;
      })
    }));
    const pendingTextures = textureRows.filter(texture => texture.ready === false).length;
    const unknownTextureReadiness = textureRows.filter(texture => texture.ready === null).length;

    const terrainHeightAt = typeof context.terrainHeightAt === 'function' ? context.terrainHeightAt : null;
    const islands = (Array.isArray(context.land) ? context.land : []).map((island, index) => {
      const samples = [];
      if (terrainHeightAt && finite(island.x) && finite(island.z) && finite(island.r)) {
        for (const ratio of [0, 0.35, 0.7]) {
          const directions = ratio === 0 ? [0] : Array.from({ length: 8 }, (_, direction) => direction * Math.PI / 4);
          for (const angle of directions) {
            const x = island.x + Math.cos(angle) * island.r * ratio;
            const z = island.z + Math.sin(angle) * island.r * ratio;
            const y = safeCall(() => terrainHeightAt(x, z), null);
            samples.push({ x: round(x), z: round(z), radiusRatio: ratio, y: y === null || y === undefined ? null : round(Number(y), 3) });
          }
        }
      }
      const validHeights = samples.map(sample => sample.y).filter(finite);
      const minimum = validHeights.length ? Math.min(...validHeights) : null;
      const maximum = validHeights.length ? Math.max(...validHeights) : null;
      return {
        index,
        name: String(island.name || 'Island ' + (index + 1)),
        center: { x: round(island.x), z: round(island.z) },
        radius: round(island.r, 2),
        centerTerrainY: samples.find(sample => sample.radiusRatio === 0)?.y ?? null,
        terrainHeights: {
          sampleCount: samples.length,
          validSampleCount: validHeights.length,
          minimum,
          maximum,
          range: minimum === null || maximum === null ? null : round(maximum - minimum, 3),
          samples
        },
        terrainMesh: context.islandTerrainMeshes && context.islandTerrainMeshes[index]
          ? String(context.islandTerrainMeshes[index].name || 'terrain-mesh') : null
      };
    });


    // Compare visible mesh bounds with the rendered terrain at the same world-space X/Z.
    // This is an audit only: it never hides, moves, deletes or repairs scene objects.
    const terrainMeshSet = new Set((Array.isArray(context.islandTerrainMeshes) ? context.islandTerrainMeshes : []).filter(Boolean));
    const terrainObjectItems = [];
    let terrainObjectCheckedCount = 0;
    let terrainObjectUnmeasurableCount = 0;
    let terrainObjectBuriedCount = 0;
    let terrainObjectPenetratingCount = 0;
    let terrainObjectIntentionalEmbedCount = 0;
    let terrainObjectOffscreenReferenceCount = 0;
    const terrainObjectIntentionalEmbedItems = [];
    const terrainObjectOffscreenReferenceNames = [];
    // Exclude terrain overlays, surface ribbons and known non-solid helpers from grounding checks.
    const terrainSkipName = /(?:heightfield|terrain|water[-_ ]?surface|sea[-_ ]?surface|shore|beach|submerged|seabed|foam|reflection|sky|cloud|particle|splash|shadowmap|ground[-_ ]?surface|footprint|packedearthtrail|trail|road|path|decal|surfaceoverlay)/i;
    for (let meshIndex = 0; meshIndex < meshRows.length; meshIndex++) {
      const row = meshRows[meshIndex];
      const mesh = selectedMeshes[meshIndex];
      const bounds = row && row.bounds;
      if (!row || !mesh || !row.enabled || !row.visible || terrainMeshSet.has(mesh) ||
          terrainSkipName.test(row.name) || !bounds || bounds.finite !== true ||
          !bounds.min || !bounds.max || !bounds.size ||
          bounds.size.x > 100 || bounds.size.z > 100 || bounds.size.y > 100 ||
          !(row.vertices > 0)) continue;
      const minX = bounds.min.x, maxX = bounds.max.x;
      const minZ = bounds.min.z, maxZ = bounds.max.z;
      const midX = (minX + maxX) / 2, midZ = (minZ + maxZ) / 2;
      let nearestIsland = null;
      for (let islandIndex = 0; islandIndex < (Array.isArray(context.land) ? context.land.length : 0); islandIndex++) {
        const island = context.land[islandIndex];
        if (!island || !finite(island.x) || !finite(island.z) || !finite(island.r) || island.r <= 0) continue;
        const distance = Math.hypot(midX - island.x, midZ - island.z);
        if (distance <= island.r * 1.15 && (!nearestIsland || distance < nearestIsland.distanceMeters)) {
          nearestIsland = {
            index: islandIndex,
            name: String(island.name || 'Island ' + (islandIndex + 1)),
            distanceMeters: round(distance, 2)
          };
        }
      }
      // The terrain height provider falls back to sea level outside islands.
      // Ship hardware, buoys and offshore anchors are not land-grounding defects.
      if (!nearestIsland) continue;
      const points = [
        { x: midX, z: midZ, sample: 'center' },
        { x: minX, z: minZ, sample: 'south-west' },
        { x: minX, z: maxZ, sample: 'north-west' },
        { x: maxX, z: minZ, sample: 'south-east' },
        { x: maxX, z: maxZ, sample: 'north-east' }
      ];
      const heightSamples = terrainHeightAt ? points.map(point => {
        const y = safeCall(() => terrainHeightAt(point.x, point.z), null);
        return finite(y) ? { ...point, y } : null;
      }).filter(Boolean) : [];
      if (heightSamples.length < 3) {
        terrainObjectUnmeasurableCount++;
        continue;
      }
      terrainObjectCheckedCount++;
      const minGroundY = Math.min(...heightSamples.map(sample => sample.y));
      const maxGroundY = Math.max(...heightSamples.map(sample => sample.y));
      const centerSample = heightSamples.find(sample => sample.sample === 'center') || heightSamples[0];
      const objectTopY = bounds.max.y;
      const objectBottomY = bounds.min.y;
      const burialToleranceMeters = 0.08;
      // Asset source meshes and reusable geometry templates are sometimes parked far
      // below the playable world while remaining enabled/visible to Babylon. They are
      // not buried gameplay objects and must not become false terrain defects.
      if (objectTopY < minGroundY - 100) {
        terrainObjectOffscreenReferenceCount++;
        if (terrainObjectOffscreenReferenceNames.length < 50) terrainObjectOffscreenReferenceNames.push(String(row.name || row.id || 'unnamed-reference'));
        continue;
      }
      const terrainClearanceSamples = heightSamples.map(sample => ({
        sample: sample.sample,
        x: round(sample.x, 3),
        z: round(sample.z, 3),
        terrainY: round(sample.y, 3),
        objectBottomY: round(objectBottomY, 3),
        bottomBelowTerrainMeters: round(sample.y - objectBottomY, 3)
      }));
      // Use the centre sample for base penetration. The highest corner on a slope
      // is not a valid reason to report a rock/tree-root as buried.
      const centerPenetrationDepth = centerSample.y - objectBottomY;
      const fullyBuried = objectTopY < minGroundY - burialToleranceMeters;
      const penetrates = !fullyBuried && centerPenetrationDepth > burialToleranceMeters;
      if (!fullyBuried && !penetrates) continue;
      const objectName = String(row.name || row.id || '');
      const objectHeight = Math.max(0, objectTopY - objectBottomY);
      const naturalTree = /^NorseForestTree_(?:oak|pine|spruce)_\d+_\d+$/i.test(objectName);
      const naturalBoulder = /^graniteBoulder_\d+$/i.test(objectName);
      const intentionalEmbedKind = naturalTree ? 'vegetation-root' : naturalBoulder ? 'natural-boulder' : null;
      const intentionalEmbedLimit = naturalTree ? 0.35 :
        naturalBoulder ? Math.min(1.25, objectHeight * 0.45) : 0;
      const intentionallySeated = penetrates && !!intentionalEmbedKind &&
        centerPenetrationDepth <= intentionalEmbedLimit;
      const terrainItem = {
        uniqueId: row.uniqueId,
        name: row.name,
        id: row.id,
        parent: row.parent,
        material: row.material,
        vertices: row.vertices,
        enabled: row.enabled,
        visible: row.visible,
        status: fullyBuried ? 'fully-buried' : intentionallySeated ? 'intentionally-seated' : 'penetrates-terrain',
        classification: intentionallySeated ? intentionalEmbedKind : 'terrain-clearance-review',
        worldPosition: row.position,
        bounds: { min: bounds.min, max: bounds.max, size: bounds.size },
        terrain: {
          centerGroundY: round(centerSample.y, 3),
          minimumSampledGroundY: round(minGroundY, 3),
          maximumSampledGroundY: round(maxGroundY, 3),
          sampledPoints: heightSamples.length,
          burialToleranceMeters,
          objectBottomY: round(objectBottomY, 3),
          objectTopY: round(objectTopY, 3),
          buriedDepthMeters: fullyBuried ? round(minGroundY - objectTopY, 3) : null,
          penetrationDepthMeters: round(centerPenetrationDepth, 3),
          intentionalEmbedLimitMeters: intentionallySeated ? round(intentionalEmbedLimit, 3) : null,
          terrainClearanceSamples
        },
        nearestIsland
      };
      if (intentionallySeated) {
        terrainObjectIntentionalEmbedCount++;
        if (terrainObjectIntentionalEmbedItems.length < 100) terrainObjectIntentionalEmbedItems.push(terrainItem);
        continue;
      }
      if (fullyBuried) terrainObjectBuriedCount++;
      else terrainObjectPenetratingCount++;
      if (terrainObjectItems.length < 500) terrainObjectItems.push(terrainItem);
    }
    const terrainObjectAudit = {
      checkedCount: terrainObjectCheckedCount,
      candidateCount: terrainObjectBuriedCount + terrainObjectPenetratingCount,
      fullyBuriedCount: terrainObjectBuriedCount,
      penetratingCount: terrainObjectPenetratingCount,
      intentionalEmbeddedCount: terrainObjectIntentionalEmbedCount,
      intentionalEmbeddedItems: terrainObjectIntentionalEmbedItems,
      excludedOffscreenReferenceCount: terrainObjectOffscreenReferenceCount,
      excludedOffscreenReferenceNames: terrainObjectOffscreenReferenceNames,
      unmeasurableCount: terrainObjectUnmeasurableCount,
      returned: terrainObjectItems.length,
      truncated: Math.max(0, terrainObjectBuriedCount + terrainObjectPenetratingCount - terrainObjectItems.length),
      complete: includeMeshes && meshRows.length === allMeshes.length && !!terrainHeightAt,
      meshInventoryCount: allMeshes.length,
      meshInventoryReturned: meshRows.length,
      terrainHeightSource: terrainHeightAt ? 'rendered-terrain-surface' : 'unavailable',
      items: terrainObjectItems
    };

    const player = context.player || null;
    const playerRoot = player && player.root;
    const playerPosition = readPosition(playerRoot);
    const playerGroundY = playerPosition && terrainHeightAt
      ? round(safeCall(() => terrainHeightAt(playerPosition.x, playerPosition.z), null), 3) : null;
    const playerActor = playerRoot ? actorRecord({ root: playerRoot, alive: true }, 'player') : null;
    if (playerActor) {
      playerActor.groundY = playerGroundY;
      playerActor.groundClearance = playerGroundY === null ? null : round(playerPosition.y - playerGroundY, 3);
      const diagnostics = context.playerDiagnostics && typeof context.playerDiagnostics === 'object' ? context.playerDiagnostics : {};
      playerActor.modelReady = diagnostics.modelReady === true;
      playerActor.manualLocomotion = diagnostics.manualLocomotion === true;
      playerActor.action = diagnostics.action == null ? null : String(diagnostics.action);
      playerActor.mode = diagnostics.mode == null ? null : String(diagnostics.mode);
      playerActor.animation = {
        current: diagnostics.currentGroup == null ? null : String(diagnostics.currentGroup),
        currentPlaying: diagnostics.currentGroupPlaying === true,
        walk: diagnostics.walkGroup == null ? null : String(diagnostics.walkGroup),
        walkPlaying: diagnostics.walkPlaying === true,
        run: diagnostics.runGroup == null ? null : String(diagnostics.runGroup),
        runPlaying: diagnostics.runPlaying === true
      };
    }

    const structuresAudit = mapStructureAudit(context.lastHabitableStructureAudit);
    const registry = Array.isArray(context.habitableStructureRegistry) ? context.habitableStructureRegistry : [];
    const registeredStructures = registry.slice(0, 500).map(entry => {
      const rootNode = entry && entry.root;
      return {
        name: String(rootNode && (rootNode.name || rootNode.id) || entry && entry.kind || 'unnamed-structure'),
        kind: entry && entry.kind ? String(entry.kind) : null,
        islandIndex: finite(entry && entry.islandIndex) ? entry.islandIndex : null,
        footprintRadius: finite(entry && entry.footprintRadius) ? round(entry.footprintRadius, 2) : null,
        baseOffset: finite(entry && entry.baseOffset) ? round(entry.baseOffset, 3) : null,
        lastStatus: entry && entry.lastStatus ? String(entry.lastStatus) : null,
        lastAction: entry && entry.lastAction ? String(entry.lastAction) : null,
        position: readPosition(rootNode),
        enabled: rootNode ? safeCall(() => typeof rootNode.isEnabled === 'function' ? rootNode.isEnabled() : rootNode.isVisible !== false, null) : null
      };
    });

    const animationGroups = Array.isArray(scene.animationGroups) ? scene.animationGroups : [];
    const animationRows = animationGroups.slice(0, 500).map(group => ({
      name: String(group.name || 'unnamed-animation'),
      playing: group.isPlaying === true,
      from: finite(group.from) ? group.from : null,
      to: finite(group.to) ? group.to : null,
      targetedAnimations: Array.isArray(group.targetedAnimations) ? group.targetedAnimations.length : null
    }));

    const villageRows = (Array.isArray(context.villages) ? context.villages : []).map((village, index) => ({
      index,
      name: String(village.name || 'Aldea ' + (index + 1)),
      claimed: village.claimed === true,
      guardCount: Array.isArray(village.guards) ? village.guards.length : 0,
      aliveGuardCount: Array.isArray(village.guards) ? village.guards.filter(guard => guard && guard.alive !== false).length : 0,
      position: { x: round(village.x), z: round(village.z) }
    }));

    const meshTransformIssues = meshRows.filter(mesh =>
      !mesh.position || !finite(mesh.position.x) || !finite(mesh.position.y) || !finite(mesh.position.z) ||
      mesh.bounds.finite === false
    ).map(mesh => ({
      uniqueId: mesh.uniqueId, name: mesh.name, position: mesh.position,
      boundsFinite: mesh.bounds.finite
    }));

    const collisionMeshes = meshRows.filter(mesh => mesh.checkCollisions).length;
    const worldColliders = Array.isArray(context.worldColliders) ? context.worldColliders : [];
    const colliderRows = worldColliders.slice(0, 1500).map((collider, index) => ({
      index,
      name: String(collider && (collider.name || collider.id || collider.node?.name || collider.mesh?.name) || 'world-collider-' + index),
      type: collider && collider.type != null ? String(collider.type) : null,
      x: round(collider?.x, 3),
      z: round(collider?.z, 3),
      radius: finite(collider?.r) ? round(collider.r, 3) : null,
      halfWidth: finite(collider?.hx) ? round(collider.hx, 3) : null,
      halfDepth: finite(collider?.hz) ? round(collider.hz, 3) : null,
      active: collider && collider.active === undefined ? true : !!(collider && collider.active)
    }));
    const invalidColliderCount = colliderRows.filter(collider => collider.x === null || collider.z === null).length;
    const terrainRanges = islands.map(island => island.terrainHeights.range).filter(finite);
    const overallTerrainRange = terrainRanges.length
      ? { minimum: round(Math.min(...islands.map(island => island.terrainHeights.minimum).filter(finite)), 3),
          maximum: round(Math.max(...islands.map(island => island.terrainHeights.maximum).filter(finite)), 3) }
      : null;
    const enemyShipCrew = (Array.isArray(context.enemyShips) ? context.enemyShips : [])
      .flatMap(vessel => Array.isArray(vessel && vessel.crew) ? vessel.crew : []);
    const actorSets = {
      player: playerActor,
      hostileVillageGuards: mapActors(context.enemies, 'hostile-village-guard', maxActors),
      campGuards: mapActors(context.campGuards, 'camp-guard', maxActors),
      companions: mapActors(context.companions, 'companion', maxActors),
      enemyShipCrew: mapActors(enemyShipCrew, 'enemy-ship-crew', maxActors),
      wildlife: mapActors(context.ambientFauna, 'wildlife', maxActors),
      ambientPeople: mapActors(context.ambientPeople, 'ambient-person', maxActors),
      ambientBirds: mapActors(context.ambientBirds, 'ambient-bird', maxActors)
    };

    const runtime = context.runtime && typeof context.runtime === 'object' ? context.runtime : {};
    return {
      schemaVersion: 1,
      kind: 'babylon-world-inspection',
      capturedAt: new Date().toISOString(),
      source: 'Babylon.js runtime · same-origin game scene',
      runtime: {
        gameStarted: runtime.gameStarted === true,
        worldUpdatePhase: runtime.worldUpdatePhase == null ? null : String(runtime.worldUpdatePhase),
        worldUpdateCount: finite(runtime.worldUpdateCount) ? runtime.worldUpdateCount : null,
        fps: finite(runtime.fps) ? runtime.fps : null,
        graphicsProfile: runtime.graphicsProfile == null ? null : String(runtime.graphicsProfile),
        gameplayEntryWarmup: runtime.gameplayEntryWarmup && typeof runtime.gameplayEntryWarmup === 'object' ? {
          state: runtime.gameplayEntryWarmup.state == null ? null : String(runtime.gameplayEntryWarmup.state),
          active: runtime.gameplayEntryWarmup.active === true,
          durationMs: finite(runtime.gameplayEntryWarmup.durationMs) ? round(runtime.gameplayEntryWarmup.durationMs, 1) : null,
          renderedFrames: finite(runtime.gameplayEntryWarmup.renderedFrames) ? runtime.gameplayEntryWarmup.renderedFrames : null,
          stableFrames: finite(runtime.gameplayEntryWarmup.stableFrames) ? runtime.gameplayEntryWarmup.stableFrames : null,
          requiredStableFrames: finite(runtime.gameplayEntryWarmup.requiredStableFrames) ? runtime.gameplayEntryWarmup.requiredStableFrames : null,
          shaderCompileStatus: runtime.gameplayEntryWarmup.shaderCompileStatus == null ? null : String(runtime.gameplayEntryWarmup.shaderCompileStatus),
          shaderCompileError: runtime.gameplayEntryWarmup.shaderCompileError == null ? null : String(runtime.gameplayEntryWarmup.shaderCompileError),
          waitingItems: finite(runtime.gameplayEntryWarmup.waitingItems) ? runtime.gameplayEntryWarmup.waitingItems : null,
          lastFrameMs: finite(runtime.gameplayEntryWarmup.lastFrameMs) ? round(runtime.gameplayEntryWarmup.lastFrameMs, 2) : null,
          lastRenderCpuMs: finite(runtime.gameplayEntryWarmup.lastRenderCpuMs) ? round(runtime.gameplayEntryWarmup.lastRenderCpuMs, 2) : null
        } : null,
        wildlifeRuntime: runtime.wildlifeRuntime && typeof runtime.wildlifeRuntime === 'object' ? {
          samples: finite(runtime.wildlifeRuntime.samples) ? runtime.wildlifeRuntime.samples : null,
          lastMs: finite(runtime.wildlifeRuntime.lastMs) ? round(runtime.wildlifeRuntime.lastMs, 3) : null,
          p95Ms: finite(runtime.wildlifeRuntime.p95Ms) ? round(runtime.wildlifeRuntime.p95Ms, 3) : null,
          maxMs: finite(runtime.wildlifeRuntime.maxMs) ? round(runtime.wildlifeRuntime.maxMs, 3) : null,
          aiDecisionTicks: finite(runtime.wildlifeRuntime.aiDecisionTicks) ? runtime.wildlifeRuntime.aiDecisionTicks : null,
          groundChecks: finite(runtime.wildlifeRuntime.groundChecks) ? runtime.wildlifeRuntime.groundChecks : null,
          collisionChecks: finite(runtime.wildlifeRuntime.collisionChecks) ? runtime.wildlifeRuntime.collisionChecks : null,
          playerCollisionChecks: finite(runtime.wildlifeRuntime.playerCollisionChecks) ? runtime.wildlifeRuntime.playerCollisionChecks : null,
          playerCollisionBlocks: finite(runtime.wildlifeRuntime.playerCollisionBlocks) ? runtime.wildlifeRuntime.playerCollisionBlocks : null,
          loaded: finite(runtime.wildlifeRuntime.loaded) ? runtime.wildlifeRuntime.loaded : null,
          rigs: Array.isArray(runtime.wildlifeRuntime.rigs) ? runtime.wildlifeRuntime.rigs.slice(0, 8).map(rig => ({
            id: rig.id == null ? null : String(rig.id),
            kind: rig.kind == null ? null : String(rig.kind),
            activeAnimation: rig.activeAnimation == null ? null : String(rig.activeAnimation),
            movementAccepted: rig.movementAccepted === true,
            blockedReason: rig.blockedReason == null ? null : String(rig.blockedReason),
            velocity: rig.velocity && typeof rig.velocity === 'object' ? {
              x: finite(rig.velocity.x) ? round(rig.velocity.x, 3) : null,
              z: finite(rig.velocity.z) ? round(rig.velocity.z, 3) : null
            } : null,
            position: rig.position && typeof rig.position === 'object' ? {
              x: finite(rig.position.x) ? round(rig.position.x, 3) : null,
              y: finite(rig.position.y) ? round(rig.position.y, 3) : null,
              z: finite(rig.position.z) ? round(rig.position.z, 3) : null
            } : null,
            collisionRadius: finite(rig.collisionRadius) ? round(rig.collisionRadius, 3) : null,
            bodyCenterOffset: rig.bodyCenterOffset && typeof rig.bodyCenterOffset === 'object' ? {
              x: finite(rig.bodyCenterOffset.x) ? round(rig.bodyCenterOffset.x, 3) : null,
              z: finite(rig.bodyCenterOffset.z) ? round(rig.bodyCenterOffset.z, 3) : null
            } : null
          })) : [],
          complete: runtime.wildlifeRuntime.complete === true
        } : null
      },
      scene: {
        meshCount: allMeshes.length,
        transformNodeCount: Array.isArray(scene.transformNodes) ? scene.transformNodes.length : null,
        materialCount: Array.isArray(scene.materials) ? scene.materials.length : null,
        textureCount: textures.length,
        pendingTextureCount: pendingTextures,
        unknownTextureReadinessCount: unknownTextureReadiness,
        animationGroupCount: animationGroups.length,
        playingAnimationGroupCount: animationRows.filter(row => row.playing).length,
        activeMeshCount: safeCall(() => scene.getActiveMeshes && scene.getActiveMeshes().length, null),
        totalVertices: safeCall(() => scene.getTotalVertices && scene.getTotalVertices(), null),
        collisionsEnabled: scene.collisionsEnabled === true,
        collisionEnabledMeshCount: collisionMeshes,
        worldColliderCount: worldColliders.length
      },
      collisions: {
        sceneCollisionsEnabled: scene.collisionsEnabled === true,
        collisionEnabledMeshCount: collisionMeshes,
        customColliderCount: worldColliders.length,
        returned: colliderRows.length,
        truncated: Math.max(0, worldColliders.length - colliderRows.length),
        invalidPositionCount: invalidColliderCount,
        items: colliderRows
      },
      terrain: {
        islandsSampled: islands.filter(island => island.terrainHeights.validSampleCount > 0).length,
        sampleCount: islands.reduce((sum, island) => sum + island.terrainHeights.validSampleCount, 0),
        overallHeightRange: overallTerrainRange
      },
      terrainObjects: terrainObjectAudit,
      islands: {
        expectedCount: 13,
        count: islands.length,
        complete: islands.length === 13,
        items: islands
      },
      actors: {
        player: actorSets.player,
        hostileVillageGuards: actorSets.hostileVillageGuards,
        campGuards: actorSets.campGuards,
        companions: actorSets.companions,
        wildlife: actorSets.wildlife,
        ambientPeople: actorSets.ambientPeople,
        ambientBirds: actorSets.ambientBirds,
        enemyShipCrew: actorSets.enemyShipCrew,
        villages: villageRows
      },
      structures: {
        registeredCount: registry.length,
        registered: registeredStructures,
        auditAvailable: !!structuresAudit,
        audit: structuresAudit
      },
      animations: {
        count: animationGroups.length,
        playingCount: animationRows.filter(row => row.playing).length,
        items: animationRows
      },
      textures: {
        count: textures.length,
        pendingCount: pendingTextures,
        unknownReadinessCount: unknownTextureReadiness,
        items: textureRows
      },
      meshes: {
        count: allMeshes.length,
        returned: meshRows.length,
        truncated: Math.max(0, allMeshes.length - meshRows.length),
        included: includeMeshes,
        items: meshRows,
        invalidTransformCount: meshTransformIssues.length,
        invalidTransforms: meshTransformIssues.slice(0, 100)
      },
      captureLimits: { maxMeshes, maxActors },
      dataQuality: {
        sceneAvailable: true,
        islandRegistryComplete: islands.length === 13,
        fullMeshInventory: includeMeshes && meshRows.length === allMeshes.length,
        structureAuditAvailable: !!structuresAudit,
        textureReadinessComplete: textureRows.length === textures.length,
        colliderInventoryComplete: colliderRows.length === worldColliders.length,
        terrainSamplesAvailable: islands.every(island => island.terrainHeights.validSampleCount > 0)
      }
    };
  }

  root.ELSNWorldInspection = Object.freeze({ schemaVersion: 1, capture });
})(typeof window !== 'undefined' ? window : globalThis);
