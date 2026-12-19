/* ==========================================================================
   Cadence Music Player — Vanilla JavaScript
   Features:
   - Local audio file selection & drag-and-drop playlist building
   - Optional built-in synthesized sample tracks (real playable WAV audio)
   - Play, Pause, Next, Previous, Seek bar, Volume & Mute controls
   - Autoplay toggle (saved in localStorage)
   - Full keyboard shortcuts & graceful empty-playlist handling
   ========================================================================== */

(function () {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. DOM Element References
  // --------------------------------------------------------------------------
  const audio = document.getElementById("audioElement");
  const fileInput = document.getElementById("fileInput");

  const addFilesHeaderBtn = document.getElementById("addFilesHeaderBtn");
  const addFilesEmptyBtn = document.getElementById("addFilesEmptyBtn");
  const loadSamplesHeaderBtn = document.getElementById("loadSamplesHeaderBtn");
  const loadSamplesEmptyBtn = document.getElementById("loadSamplesEmptyBtn");
  const clearPlaylistBtn = document.getElementById("clearPlaylistBtn");

  const vinylDisc = document.getElementById("vinylDisc");
  const trackTitleEl = document.getElementById("trackTitle");
  const trackArtistEl = document.getElementById("trackArtist");
  const trackMetaEl = document.getElementById("trackMeta");

  const seekBar = document.getElementById("seekBar");
  const currentTimeEl = document.getElementById("currentTime");
  const totalDurationEl = document.getElementById("totalDuration");

  const prevBtn = document.getElementById("prevBtn");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const nextBtn = document.getElementById("nextBtn");
  const playIcon = document.getElementById("playIcon");
  const pauseIcon = document.getElementById("pauseIcon");

  const muteBtn = document.getElementById("muteBtn");
  const volumeBar = document.getElementById("volumeBar");
  const volumeValueEl = document.getElementById("volumeValue");
  const volumeHighIcon = document.getElementById("volumeHighIcon");
  const volumeLowIcon = document.getElementById("volumeLowIcon");
  const volumeMutedIcon = document.getElementById("volumeMutedIcon");

  const autoplayToggle = document.getElementById("autoplayToggle");
  const statusMessageEl = document.getElementById("statusMessage");

  const dropZone = document.getElementById("dropZone");
  const emptyState = document.getElementById("emptyState");
  const playlistList = document.getElementById("playlistList");
  const playlistSummaryEl = document.getElementById("playlistSummary");

  // --------------------------------------------------------------------------
  // 2. Player State & Storage Keys
  // --------------------------------------------------------------------------
  const STORAGE_KEYS = {
    volume: "cadence_player_volume",
    autoplay: "cadence_player_autoplay",
  };

  const state = {
    playlist: [],        // Array of { id, title, artist, url, duration, isObjectUrl }
    currentIndex: -1,    // -1 when playlist is empty or nothing selected
    isPlaying: false,
    autoplay: true,
    volume: 0.8,         // 0.0 to 1.0
    previousVolume: 0.8, // Restored when unmuting
    isSeeking: false,
    nextId: 1,
    statusTimer: null,
  };

  // Subtle warm/earthy vinyl label palettes derived per track
  const DISC_PALETTES = [
    ["#e8a33d", "#75440f"],
    ["#c97b63", "#5c2a1e"],
    ["#6ea39f", "#244745"],
    ["#b394c4", "#443052"],
    ["#d19c54", "#5c3f14"],
    ["#7b9ec7", "#273e59"],
  ];

  // --------------------------------------------------------------------------
  // 3. Helper Functions
  // --------------------------------------------------------------------------

  /** Format seconds into mm:ss (safely handles NaN / Infinity / negatives). */
  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }

  /** Update the visual amber fill of a range slider using a CSS custom property. */
  function setRangeFill(inputEl, percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    inputEl.style.setProperty("--fill", `${clamped}%`);
  }

  /** Parse "Artist - Song Title.mp3" into clean { title, artist } values. */
  function parseTrackMetadata(filename) {
    const withoutExt = filename.replace(/\.[^/.]+$/, "").trim();
    const cleaned = withoutExt.replace(/_/g, " ").replace(/\s+/g, " ");

    const separators = [" - ", " – ", " — "];
    for (const sep of separators) {
      if (cleaned.includes(sep)) {
        const parts = cleaned.split(sep);
        const artist = parts.shift().trim();
        const title = parts.join(sep).trim();
        if (artist && title) {
          return { title, artist };
        }
      }
    }

    return {
      title: cleaned || "Untitled Track",
      artist: "Local Audio",
    };
  }

  /** Choose a consistent vinyl label palette for a given track ID. */
  function applyDiscPalette(trackId) {
    if (trackId === null) {
      document.documentElement.style.setProperty("--disc-accent", "#e8a33d");
      document.documentElement.style.setProperty("--disc-accent-deep", "#75440f");
      return;
    }
    const [light, deep] = DISC_PALETTES[trackId % DISC_PALETTES.length];
    document.documentElement.style.setProperty("--disc-accent", light);
    document.documentElement.style.setProperty("--disc-accent-deep", deep);
  }

  /** Display a short accessible status message below the controls. */
  function showStatus(message, isError = false) {
    if (state.statusTimer) {
      clearTimeout(state.statusTimer);
    }
    statusMessageEl.textContent = message;
    statusMessageEl.classList.toggle("is-error", isError);
    if (message) {
      state.statusTimer = setTimeout(() => {
        statusMessageEl.textContent = "";
        statusMessageEl.classList.remove("is-error");
      }, 3200);
    }
  }

  /** Safely read/write preferences in localStorage. */
  function loadPreferences() {
    try {
      const savedVol = localStorage.getItem(STORAGE_KEYS.volume);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          state.volume = parsed;
          state.previousVolume = parsed > 0 ? parsed : 0.8;
        }
      }
      const savedAutoplay = localStorage.getItem(STORAGE_KEYS.autoplay);
      if (savedAutoplay === "true" || savedAutoplay === "false") {
        state.autoplay = savedAutoplay === "true";
      }
    } catch {
      // Ignore storage restrictions (e.g., private browsing)
    }
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage errors
    }
  }

  /** Read audio duration asynchronously so playlist rows show accurate lengths. */
  function probeTrackDuration(track) {
    const tempAudio = document.createElement("audio");
    tempAudio.preload = "metadata";
    tempAudio.src = track.url;

    const cleanup = () => {
      tempAudio.removeEventListener("loadedmetadata", onLoaded);
      tempAudio.removeEventListener("error", onError);
      tempAudio.src = "";
    };

    const onLoaded = () => {
      if (Number.isFinite(tempAudio.duration)) {
        track.duration = tempAudio.duration;
        renderPlaylist();
        updateHeaderAndMeta();
      }
      cleanup();
    };

    const onError = () => {
      cleanup();
    };

    tempAudio.addEventListener("loadedmetadata", onLoaded);
    tempAudio.addEventListener("error", onError);
  }

  // --------------------------------------------------------------------------
  // 4. Built-In Sample Audio Synthesizer (Pure JS WAV Generator)
  // Generates real playable music loops in memory with zero external URLs.
  // --------------------------------------------------------------------------
  function generateChordWavUrl(chords, chordDurationSec, tempoLabel) {
    const sampleRate = 22050;
    const totalSeconds = chords.length * chordDurationSec;
    const totalSamples = Math.floor(sampleRate * totalSeconds);
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);

    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    // Standard 16-bit mono PCM WAV header
    writeString(0, "RIFF");
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, totalSamples * 2, true);

    const chordSamples = Math.floor(sampleRate * chordDurationSec);
    const beatFreq = tempoLabel;

    for (let i = 0; i < totalSamples; i++) {
      const chordIndex = Math.min(chords.length - 1, Math.floor(i / chordSamples));
      const localIndex = i % chordSamples;
      const tChord = localIndex / sampleRate;
      const tGlobal = i / sampleRate;

      // Soft attack and warm release envelope for each chord
      const attack = Math.min(1, tChord / 0.12);
      const release = Math.min(1, (chordDurationSec - tChord) / 0.35);
      const envelope = attack * release;

      // Subtle rhythmic pulse so the loop feels musical
      const pulse = 0.78 + 0.22 * Math.sin(2 * Math.PI * beatFreq * tGlobal);

      const notes = chords[chordIndex];
      let sample = 0;
      for (let n = 0; n < notes.length; n++) {
        const freq = notes[n];
        // Blend fundamental sine with gentle warm overtone
        sample +=
          Math.sin(2 * Math.PI * freq * tGlobal) * 0.72 +
          Math.sin(2 * Math.PI * (freq * 2) * tGlobal) * 0.12;
      }

      sample = (sample / notes.length) * envelope * pulse * 0.42;

      // Gentle overall fade-in/fade-out at track edges
      if (i < sampleRate * 0.08) sample *= i / (sampleRate * 0.08);
      if (i > totalSamples - sampleRate * 0.25) {
        sample *= Math.max(0, (totalSamples - i) / (sampleRate * 0.25));
      }

      const pcm = Math.max(-1, Math.min(1, sample)) * 32767;
      view.setInt16(44 + i * 2, pcm, true);
    }

    const blob = new Blob([buffer], { type: "audio/wav" });
    return { url: URL.createObjectURL(blob), duration: totalSeconds };
  }

  function loadSampleTracks() {
    const sampleDefinitions = [
      {
        title: "Late Evening Study",
        artist: "Cadence Sessions",
        chords: [
          [220.0, 261.63, 329.63, 392.0],  // Am7
          [174.61, 220.0, 261.63, 329.63], // Fmaj7
          [196.0, 246.94, 293.66, 392.0],  // G6
          [164.81, 196.0, 246.94, 329.63], // Em7
        ],
        chordDuration: 3.0,
        pulseHz: 0.5,
      },
      {
        title: "Harbor Rain",
        artist: "Cadence Sessions",
        chords: [
          [146.83, 220.0, 261.63, 329.63], // Dm9
          [196.0, 246.94, 329.63, 349.23], // G13
          [130.81, 196.0, 246.94, 329.63], // Cmaj7
          [164.81, 220.0, 293.66, 329.63], // Am7/E
        ],
        chordDuration: 3.5,
        pulseHz: 0.42,
      },
      {
        title: "Paper Lanterns",
        artist: "Cadence Sessions",
        chords: [
          [196.0, 246.94, 293.66, 369.99], // Gmaj7
          [164.81, 196.0, 246.94, 293.66], // Em7
          [130.81, 196.0, 246.94, 293.66], // Cmaj9
          [146.83, 220.0, 261.63, 369.99], // D7
        ],
        chordDuration: 3.2,
        pulseHz: 0.62,
      },
    ];

    const wasEmpty = state.playlist.length === 0;

    sampleDefinitions.forEach((def) => {
      const generated = generateChordWavUrl(def.chords, def.chordDuration, def.pulseHz);
      state.playlist.push({
        id: state.nextId++,
        title: def.title,
        artist: def.artist,
        url: generated.url,
        duration: generated.duration,
        isObjectUrl: true,
      });
    });

    if (wasEmpty) {
      loadTrack(0, false);
    } else {
      renderPlaylist();
      updateHeaderAndMeta();
    }

    showStatus("Loaded 3 sample tracks. Press Play or Space to listen.");
  }

  // --------------------------------------------------------------------------
  // 5. Playlist Management
  // --------------------------------------------------------------------------
  function isSupportedAudioFile(file) {
    if (file.type && file.type.startsWith("audio/")) return true;
    return /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i.test(file.name);
  }

  function addAudioFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = files.filter(isSupportedAudioFile);
    const rejectedCount = files.length - validFiles.length;

    if (validFiles.length === 0) {
      showStatus("Please select valid audio files (MP3, WAV, OGG, M4A, FLAC).", true);
      return;
    }

    const wasEmpty = state.playlist.length === 0;

    validFiles.forEach((file) => {
      const { title, artist } = parseTrackMetadata(file.name);
      const track = {
        id: state.nextId++,
        title,
        artist,
        url: URL.createObjectURL(file),
        duration: NaN,
        isObjectUrl: true,
      };
      state.playlist.push(track);
      probeTrackDuration(track);
    });

    if (wasEmpty) {
      loadTrack(0, false);
    } else {
      renderPlaylist();
      updateHeaderAndMeta();
    }

    const plural = validFiles.length === 1 ? "track" : "tracks";
    if (rejectedCount > 0) {
      showStatus(`Added ${validFiles.length} ${plural}. Skipped ${rejectedCount} unsupported file(s).`);
    } else {
      showStatus(`Added ${validFiles.length} ${plural} to playlist.`);
    }
  }

  function loadTrack(index, shouldAutoplay = false) {
    if (index < 0 || index >= state.playlist.length) {
      resetPlayerToEmpty();
      return;
    }

    state.currentIndex = index;
    const track = state.playlist[index];

    audio.src = track.url;
    audio.load();

    trackTitleEl.textContent = track.title;
    trackArtistEl.textContent = track.artist;
    currentTimeEl.textContent = "0:00";
    totalDurationEl.textContent = Number.isFinite(track.duration)
      ? formatTime(track.duration)
      : "0:00";
    seekBar.value = "0";
    setRangeFill(seekBar, 0);
    applyDiscPalette(track.id);

    updateControlsEnabledState();
    updateHeaderAndMeta();
    renderPlaylist();

    if (shouldAutoplay) {
      playCurrentAudio();
    } else {
      state.isPlaying = false;
      updatePlayPauseUI();
    }
  }

  function removeTrack(index) {
    if (index < 0 || index >= state.playlist.length) return;

    const removed = state.playlist[index];
    const wasPlaying = state.isPlaying;
    const wasCurrent = index === state.currentIndex;

    // Free memory associated with local object URL
    if (removed.isObjectUrl) {
      URL.revokeObjectURL(removed.url);
    }

    state.playlist.splice(index, 1);

    if (state.playlist.length === 0) {
      resetPlayerToEmpty();
      showStatus("Playlist cleared.");
      return;
    }

    if (wasCurrent) {
      const nextIndex = index >= state.playlist.length ? 0 : index;
      loadTrack(nextIndex, wasPlaying);
    } else if (index < state.currentIndex) {
      state.currentIndex -= 1;
      renderPlaylist();
      updateHeaderAndMeta();
    } else {
      renderPlaylist();
      updateHeaderAndMeta();
    }

    showStatus(`Removed "${removed.title}".`);
  }

  function clearPlaylist() {
    if (state.playlist.length === 0) return;

    state.playlist.forEach((track) => {
      if (track.isObjectUrl) {
        URL.revokeObjectURL(track.url);
      }
    });

    state.playlist = [];
    resetPlayerToEmpty();
    showStatus("Playlist cleared.");
  }

  function resetPlayerToEmpty() {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();

    state.currentIndex = -1;
    state.isPlaying = false;

    trackTitleEl.textContent = "No track selected";
    trackArtistEl.textContent = "Add local audio files to start listening";
    trackMetaEl.textContent = "Playlist empty · 0:00";

    currentTimeEl.textContent = "0:00";
    totalDurationEl.textContent = "0:00";
    seekBar.value = "0";
    setRangeFill(seekBar, 0);
    applyDiscPalette(null);

    updatePlayPauseUI();
    updateControlsEnabledState();
    renderPlaylist();
    updateHeaderAndMeta();
  }

  // --------------------------------------------------------------------------
  // 6. Playback Controls
  // --------------------------------------------------------------------------
  function playCurrentAudio() {
    if (state.playlist.length === 0) {
      showStatus("Add an audio file before playing.", true);
      return;
    }
    if (state.currentIndex === -1) {
      loadTrack(0, true);
      return;
    }

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          state.isPlaying = true;
          updatePlayPauseUI();
          renderPlaylist();
        })
        .catch(() => {
          state.isPlaying = false;
          updatePlayPauseUI();
          showStatus("Unable to play this audio file.", true);
        });
    }
  }

  function pauseCurrentAudio() {
    audio.pause();
    state.isPlaying = false;
    updatePlayPauseUI();
    renderPlaylist();
  }

  function togglePlayPause() {
    if (state.playlist.length === 0) {
      showStatus("Your playlist is empty. Add audio files to play.", true);
      return;
    }
    if (state.isPlaying) {
      pauseCurrentAudio();
    } else {
      playCurrentAudio();
    }
  }

  function playNext(fromAutoplay = false) {
    if (state.playlist.length === 0) {
      showStatus("No tracks available to skip.", true);
      return;
    }

    const isLastTrack = state.currentIndex === state.playlist.length - 1;
    if (fromAutoplay && isLastTrack && state.playlist.length === 1) {
      // Single track with autoplay on: restart cleanly
      audio.currentTime = 0;
      playCurrentAudio();
      return;
    }

    const nextIndex = (state.currentIndex + 1) % state.playlist.length;
    loadTrack(nextIndex, state.isPlaying || fromAutoplay);
  }

  function playPrevious() {
    if (state.playlist.length === 0) {
      showStatus("No tracks available.", true);
      return;
    }

    // Standard player behavior: restart current track if past 3 seconds
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      currentTimeEl.textContent = "0:00";
      seekBar.value = "0";
      setRangeFill(seekBar, 0);
      return;
    }

    const prevIndex =
      (state.currentIndex - 1 + state.playlist.length) % state.playlist.length;
    loadTrack(prevIndex, state.isPlaying);
  }

  function handleTrackEnded() {
    if (state.playlist.length === 0) {
      resetPlayerToEmpty();
      return;
    }

    if (state.autoplay) {
      playNext(true);
    } else {
      state.isPlaying = false;
      audio.currentTime = 0;
      currentTimeEl.textContent = "0:00";
      seekBar.value = "0";
      setRangeFill(seekBar, 0);
      updatePlayPauseUI();
      renderPlaylist();
      showStatus("Playback finished. Autoplay is off.");
    }
  }

  // --------------------------------------------------------------------------
  // 7. Volume, Seeking & Autoplay
  // --------------------------------------------------------------------------
  function applyVolume(newVolume, showFeedback = false) {
    const clamped = Math.max(0, Math.min(1, newVolume));
    state.volume = clamped;
    audio.volume = clamped;

    if (clamped > 0) {
      state.previousVolume = clamped;
    }

    const pct = Math.round(clamped * 100);
    volumeBar.value = String(pct);
    setRangeFill(volumeBar, pct);
    volumeValueEl.textContent = `${pct}%`;

    volumeHighIcon.hidden = pct <= 50;
    volumeLowIcon.hidden = pct === 0 || pct > 50;
    volumeMutedIcon.hidden = pct !== 0;

    muteBtn.setAttribute("aria-label", pct === 0 ? "Unmute volume" : "Mute volume");
    savePreference(STORAGE_KEYS.volume, clamped);

    if (showFeedback) {
      showStatus(pct === 0 ? "Muted" : `Volume ${pct}%`);
    }
  }

  function toggleMute() {
    if (state.volume > 0) {
      state.previousVolume = state.volume;
      applyVolume(0, true);
    } else {
      applyVolume(state.previousVolume > 0 ? state.previousVolume : 0.8, true);
    }
  }

  function toggleAutoplay() {
    state.autoplay = !state.autoplay;
    updateAutoplayUI();
    savePreference(STORAGE_KEYS.autoplay, state.autoplay);
    showStatus(state.autoplay ? "Autoplay turned on." : "Autoplay turned off.");
  }

  function seekBy(deltaSeconds) {
    if (state.playlist.length === 0 || !Number.isFinite(audio.duration)) return;
    const target = Math.max(0, Math.min(audio.duration, audio.currentTime + deltaSeconds));
    audio.currentTime = target;
    updateProgressUI();
  }

  // --------------------------------------------------------------------------
  // 8. UI Rendering Functions
  // --------------------------------------------------------------------------
  function updateControlsEnabledState() {
    const hasTracks = state.playlist.length > 0;
    playPauseBtn.disabled = !hasTracks;
    prevBtn.disabled = !hasTracks;
    nextBtn.disabled = !hasTracks;
    seekBar.disabled = !hasTracks;
    clearPlaylistBtn.disabled = !hasTracks;
  }

  function updatePlayPauseUI() {
    playIcon.hidden = state.isPlaying;
    pauseIcon.hidden = !state.isPlaying;
    playPauseBtn.setAttribute("aria-label", state.isPlaying ? "Pause" : "Play");
    vinylDisc.classList.toggle("is-playing", state.isPlaying);
  }

  function updateAutoplayUI() {
    autoplayToggle.setAttribute("aria-checked", String(state.autoplay));
  }

  function updateProgressUI() {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      currentTimeEl.textContent = "0:00";
      setRangeFill(seekBar, 0);
      return;
    }
    const percent = (audio.currentTime / audio.duration) * 100;
    seekBar.value = String(percent);
    setRangeFill(seekBar, percent);
    currentTimeEl.textContent = formatTime(audio.currentTime);
    totalDurationEl.textContent = formatTime(audio.duration);
  }

  function updateHeaderAndMeta() {
    const count = state.playlist.length;
    const totalSeconds = state.playlist.reduce(
      (sum, track) => (Number.isFinite(track.duration) ? sum + track.duration : sum),
      0
    );
    const trackWord = count === 1 ? "track" : "tracks";
    playlistSummaryEl.textContent = `${count} ${trackWord} · ${formatTime(totalSeconds)}`;

    if (count === 0 || state.currentIndex === -1) {
      trackMetaEl.textContent = "Playlist empty · 0:00";
      return;
    }

    const activeTrack = state.playlist[state.currentIndex];
    const durationText = Number.isFinite(activeTrack.duration)
      ? formatTime(activeTrack.duration)
      : "0:00";
    trackMetaEl.textContent = `Track ${state.currentIndex + 1} of ${count} · ${durationText}`;
  }

  function renderPlaylist() {
    const hasTracks = state.playlist.length > 0;
    emptyState.hidden = hasTracks;
    playlistList.hidden = !hasTracks;

    playlistList.innerHTML = "";
    if (!hasTracks) return;

    state.playlist.forEach((track, index) => {
      const isActive = index === state.currentIndex;

      const li = document.createElement("li");
      li.className = `track-row${isActive ? " is-active" : ""}`;
      li.setAttribute("role", "button");
      li.setAttribute("tabindex", "0");
      li.setAttribute(
        "aria-label",
        `Play ${track.title} by ${track.artist}${isActive ? " (current track)" : ""}`
      );

      // Left index or active animated equalizer bars
      const indexCell = document.createElement("div");
      indexCell.className = "track-index-cell";
      if (isActive) {
        const bars = document.createElement("div");
        bars.className = `eq-bars${state.isPlaying ? "" : " is-paused"}`;
        bars.setAttribute("aria-hidden", "true");
        bars.innerHTML = "<span></span><span></span><span></span>";
        indexCell.appendChild(bars);
      } else {
        indexCell.textContent = String(index + 1).padStart(2, "0");
      }

      // Title & artist
      const info = document.createElement("div");
      info.className = "track-row-info";

      const title = document.createElement("span");
      title.className = "track-row-title";
      title.textContent = track.title;

      const artist = document.createElement("span");
      artist.className = "track-row-artist";
      artist.textContent = track.artist;

      info.appendChild(title);
      info.appendChild(artist);

      // Duration
      const duration = document.createElement("span");
      duration.className = "track-row-duration";
      duration.textContent = Number.isFinite(track.duration)
        ? formatTime(track.duration)
        : "--:--";

      // Remove button
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-track-btn";
      removeBtn.setAttribute("aria-label", `Remove ${track.title} from playlist`);
      removeBtn.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      `;
      removeBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        removeTrack(index);
      });

      // Row click / keyboard activation
      const handleRowSelect = () => {
        if (index === state.currentIndex) {
          togglePlayPause();
        } else {
          loadTrack(index, true);
        }
      };

      li.addEventListener("click", handleRowSelect);
      li.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleRowSelect();
        }
      });

      li.appendChild(indexCell);
      li.appendChild(info);
      li.appendChild(duration);
      li.appendChild(removeBtn);

      playlistList.appendChild(li);
    });
  }

  // --------------------------------------------------------------------------
  // 9. Event Listeners
  // --------------------------------------------------------------------------

  // File picker triggers
  const openFilePicker = () => fileInput.click();
  addFilesHeaderBtn.addEventListener("click", openFilePicker);
  addFilesEmptyBtn.addEventListener("click", openFilePicker);
  fileInput.addEventListener("change", () => {
    addAudioFiles(fileInput.files);
    // Reset input value so selecting the same file again still triggers change
    fileInput.value = "";
  });

  // Sample track loaders
  loadSamplesHeaderBtn.addEventListener("click", loadSampleTracks);
  loadSamplesEmptyBtn.addEventListener("click", loadSampleTracks);

  // Clear playlist
  clearPlaylistBtn.addEventListener("click", clearPlaylist);

  // Playback buttons
  playPauseBtn.addEventListener("click", togglePlayPause);
  nextBtn.addEventListener("click", () => playNext(false));
  prevBtn.addEventListener("click", playPrevious);

  // Mute & Autoplay
  muteBtn.addEventListener("click", toggleMute);
  autoplayToggle.addEventListener("click", toggleAutoplay);

  // Volume slider
  volumeBar.addEventListener("input", () => {
    applyVolume(Number(volumeBar.value) / 100);
  });

  // Seek bar
  seekBar.addEventListener("input", () => {
    state.isSeeking = true;
    const pct = Number(seekBar.value);
    setRangeFill(seekBar, pct);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      currentTimeEl.textContent = formatTime((pct / 100) * audio.duration);
    }
  });

  seekBar.addEventListener("change", () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(seekBar.value) / 100) * audio.duration;
    }
    state.isSeeking = false;
  });

  // HTML5 Audio element events
  audio.addEventListener("loadedmetadata", () => {
    if (
      state.currentIndex >= 0 &&
      state.currentIndex < state.playlist.length &&
      Number.isFinite(audio.duration)
    ) {
      state.playlist[state.currentIndex].duration = audio.duration;
      totalDurationEl.textContent = formatTime(audio.duration);
      updateHeaderAndMeta();
      renderPlaylist();
    }
  });

  audio.addEventListener("timeupdate", () => {
    if (!state.isSeeking) {
      updateProgressUI();
    }
  });

  audio.addEventListener("play", () => {
    state.isPlaying = true;
    updatePlayPauseUI();
    renderPlaylist();
  });

  audio.addEventListener("pause", () => {
    state.isPlaying = false;
    updatePlayPauseUI();
    renderPlaylist();
  });

  audio.addEventListener("ended", handleTrackEnded);

  audio.addEventListener("error", () => {
    if (state.playlist.length > 0) {
      state.isPlaying = false;
      updatePlayPauseUI();
      showStatus("Could not decode this audio file.", true);
    }
  });

  // Drag-and-drop audio files onto playlist panel
  let dragDepth = 0;

  dropZone.addEventListener("dragenter", (event) => {
    event.preventDefault();
    dragDepth += 1;
    dropZone.classList.add("is-dragover");
  });

  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
  });

  dropZone.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropZone.classList.remove("is-dragover");
    }
  });

  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropZone.classList.remove("is-dragover");
    if (event.dataTransfer && event.dataTransfer.files) {
      addAudioFiles(event.dataTransfer.files);
    }
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    const isTypingField =
      tag === "textarea" ||
      tag === "select" ||
      (tag === "input" && target.type !== "range") ||
      (target && target.isContentEditable);

    if (isTypingField || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const isInteractiveFocus = tag === "button" || tag === "a" || (target && target.getAttribute("role") === "button");
    const isRangeFocus = tag === "input" && target.type === "range";

    switch (event.code) {
      case "Space":
        if (!isInteractiveFocus) {
          event.preventDefault();
          togglePlayPause();
        }
        break;
      case "KeyK":
        event.preventDefault();
        togglePlayPause();
        break;
      case "ArrowRight":
        if (isRangeFocus) return;
        event.preventDefault();
        if (event.shiftKey) {
          playNext(false);
        } else {
          seekBy(5);
        }
        break;
      case "ArrowLeft":
        if (isRangeFocus) return;
        event.preventDefault();
        if (event.shiftKey) {
          playPrevious();
        } else {
          seekBy(-5);
        }
        break;
      case "KeyN":
        event.preventDefault();
        playNext(false);
        break;
      case "KeyP":
        event.preventDefault();
        playPrevious();
        break;
      case "ArrowUp":
        if (isRangeFocus) return;
        event.preventDefault();
        applyVolume(state.volume + 0.1, true);
        break;
      case "ArrowDown":
        if (isRangeFocus) return;
        event.preventDefault();
        applyVolume(state.volume - 0.1, true);
        break;
      case "KeyM":
        event.preventDefault();
        toggleMute();
        break;
      case "KeyA":
        event.preventDefault();
        toggleAutoplay();
        break;
      default:
        break;
    }
  });

  // --------------------------------------------------------------------------
  // 10. Initialization
  // --------------------------------------------------------------------------
  loadPreferences();
  applyVolume(state.volume);
  updateAutoplayUI();
  resetPlayerToEmpty();
})();