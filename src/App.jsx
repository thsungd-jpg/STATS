import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './App.css';
import { useLocation, useNavigate } from 'react-router-dom';

function stripRtfToText(rtf) {
  if (typeof rtf !== 'string') return '';
  // Enhanced RTF -> text cleanup
  let text = rtf;
  
  // Remove RTF header and control words
  text = text.replace(/\{\*?\\[^{}]+\}/g, ''); // Remove control groups like {\fonttbl...}
  text = text.replace(/\\[a-z]{1,32}(-?\d{1,10})?[ ]?/gi, ''); // Remove control words
  text = text.replace(/\\'[0-9a-fA-F]{2}/g, ''); // Remove hex encoded chars
  text = text.replace(/\\par[d]?/g, '\n'); // Convert paragraph breaks
  text = text.replace(/[{}]/g, ''); // Remove remaining braces
  text = text.replace(/\\/g, ''); // Remove any remaining backslashes
  text = text.replace(/\n{3,}/g, '\n\n'); // Collapse multiple newlines
  text = text.replace(/^[\s\n;*]+/, ''); // Remove leading whitespace, newlines, semicolons, and asterisks
  
  return text.trim();
}

function formatAudioTitle(path) {
  if (typeof path !== 'string') return '';
  const file = path.split('/').pop() || '';
  const noExt = file.replace(/\.[^/.]+$/, '');
  try {
    return decodeURIComponent(noExt);
  } catch (e) {
    return noExt;
  }
}

const DEFAULT_DESCRIPTION = `Add a file to public/assets/text (txt, md, or rtf) to populate this description automatically.`;
const DEFAULT_TITLE = '';

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const pages = ['/gallery', '/video'];
  const currentIndex = pages.indexOf(location.pathname);
  const safeIndex = currentIndex === -1 ? 0 : currentIndex;

  const [assets, setAssets] = useState({
    images: [],
    backgroundImages: [],
    audio: [],
    videos: [],
    text: [],
  });
  const [assetsGeneratedAt, setAssetsGeneratedAt] = useState('');
  const [descriptionText, setDescriptionText] = useState(DEFAULT_DESCRIPTION);
  const [appTitle, setAppTitle] = useState(DEFAULT_TITLE);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/assets/text/TITLE.txt', { cache: 'no-store' });
        if (!res.ok) return;
        const raw = await res.text();
        if (cancelled) return;
        setAppTitle(raw.trim());
      } catch (e) {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch('/assets/assets-manifest.json', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        if (cancelled) return;

        const nextGeneratedAt = typeof json.generatedAt === 'string' ? json.generatedAt : '';
        if (nextGeneratedAt && nextGeneratedAt === assetsGeneratedAt) return;

        setAssets({
          images: Array.isArray(json.images) ? json.images : [],
          backgroundImages: Array.isArray(json.backgroundImages) ? json.backgroundImages : [],
          audio: Array.isArray(json.audio) ? json.audio : [],
          videos: Array.isArray(json.videos) ? json.videos : [],
          text: Array.isArray(json.text) ? json.text : [],
        });
        setAssetsGeneratedAt(nextGeneratedAt);
      } catch {
        // ignore
      }
    };

    load();

    // In dev, poll so file adds/removes reflect immediately even if FS events miss.
    let interval;
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV) {
      interval = setInterval(load, 1200);
    }

    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const first = Array.isArray(assets.text) ? assets.text[0] : undefined;
      if (!first) {
        setDescriptionText(DEFAULT_DESCRIPTION);
        return;
      }
      try {
        const res = await fetch(first, { cache: 'no-store' });
        if (!res.ok) return;
        const raw = await res.text();
        if (cancelled) return;
        const isRtf = first.toLowerCase().endsWith('.rtf');
        setDescriptionText(isRtf ? stripRtfToText(raw) : raw.trim());
      } catch (e) {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assets.text]);

  const backgroundImages = React.useMemo(
    () => (Array.isArray(assets.backgroundImages) ? assets.backgroundImages : []),
    [assets.backgroundImages]
  );

  useEffect(() => {
    if (!backgroundImages.length) {
      document.documentElement.style.setProperty('--bg-image', 'none');
      document.documentElement.style.setProperty('--bg-image-next', 'none');
      return undefined;
    }
    const idxRef = { current: 0 };
    const applyCurrent = () => {
      document.documentElement.style.setProperty('--bg-image', `url(${backgroundImages[idxRef.current]})`);
    };
    applyCurrent();
    if (backgroundImages.length === 1) return undefined;
    const fadeDuration = 3000;
    const interval = setInterval(() => {
      const nextIdx = (idxRef.current + 1) % backgroundImages.length;
      document.documentElement.style.setProperty('--bg-image-next', `url(${backgroundImages[nextIdx]})`);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.classList.add('bg-fading');
          setTimeout(() => {
            idxRef.current = nextIdx;
            applyCurrent();
            document.body.classList.remove('bg-fading');
          }, fadeDuration);
        });
      });
    }, 14000);
    return () => clearInterval(interval);
  }, [backgroundImages]);

  useEffect(() => {
    if (currentIndex === -1) {
      navigate(pages[0], { replace: true });
    }
  }, [currentIndex, navigate]);

  // Auto-hide navigation state
  const [navVisible, setNavVisible] = useState(true);
  const hideTimeout = useRef(null);

  // Show nav on mouse move/tap, hide after 1.2s
  useEffect(() => {
    const showNav = () => {
      setNavVisible(true);
      if (hideTimeout.current) clearTimeout(hideTimeout.current);
      hideTimeout.current = setTimeout(() => setNavVisible(false), 1200);
    };
    window.addEventListener('mousemove', showNav);
    window.addEventListener('touchstart', showNav);
    showNav(); // Start timer on mount
    return () => {
      window.removeEventListener('mousemove', showNav);
      window.removeEventListener('touchstart', showNav);
      if (hideTimeout.current) clearTimeout(hideTimeout.current);
    };
  }, []);

  const [slideDir, setSlideDir] = useState('left');

  const goLeft = () => {
    setSlideDir('left');
    const prevIndex = (safeIndex - 1 + pages.length) % pages.length;
    navigate(pages[prevIndex]);
  };
  const goRight = () => {
    setSlideDir('right');
    const nextIndex = (safeIndex + 1) % pages.length;
    navigate(pages[nextIndex]);
  };

  // Lightweight touch-swipe navigation for mobile
  const swipeStart = useRef({ x: 0, y: 0, t: 0 });
  const swipeLast = useRef({ x: 0, y: 0 });
  const swipeActive = useRef(false);
  const SWIPE_THRESHOLD = 48; // px
  const MAX_OFF_AXIS = 80; // px vertical tolerance

  const onTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const { clientX, clientY } = e.touches[0];
    swipeActive.current = true;
    swipeStart.current = { x: clientX, y: clientY, t: Date.now() };
    swipeLast.current = { x: clientX, y: clientY };
  };

  const onTouchMove = (e) => {
    if (!swipeActive.current || !e.touches || e.touches.length !== 1) return;
    const { clientX, clientY } = e.touches[0];
    swipeLast.current = { x: clientX, y: clientY };
  };

  const onTouchEnd = () => {
    if (!swipeActive.current) return;
    swipeActive.current = false;
    const dx = swipeLast.current.x - swipeStart.current.x;
    const dy = swipeLast.current.y - swipeStart.current.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD) return;
    if (Math.abs(dy) > MAX_OFF_AXIS) return;
    if (dx < 0) {
      goRight();
    } else {
      goLeft();
    }
  };

  // Shared audio player state so playback persists across pages
  const audioFiles = assets.audio;
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const audioRef = useRef(null);

  // Ensure the audio element is ready for background/lock-screen playback
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.setAttribute('webkit-playsinline', 'true');
    audioEl.preload = 'auto';
  }, []);

  useEffect(() => {
    if (!audioFiles?.length) {
      setTrackIndex(0);
      setIsPlaying(false);
      return;
    }
    if (trackIndex >= audioFiles.length) setTrackIndex(0);
  }, [audioFiles, trackIndex]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (!audioFiles?.length) {
      try {
        audioEl.removeAttribute('src');
      } catch (e) {}
      audioEl.pause();
      return;
    }
    const newSrc = audioFiles[trackIndex] || audioFiles[0];
    let resolvedSrc = newSrc;
    try {
      resolvedSrc = new URL(newSrc, window.location.origin).href;
    } catch (e) {}
    if (audioEl.src !== resolvedSrc) {
      audioEl.src = resolvedSrc;
    }
    if (isPlaying) {
      if (audioEl.paused) {
        audioEl.play().catch(() => {});
      }
    }
  }, [trackIndex, isPlaying, audioFiles]);

  // Keep playback alive when the app is backgrounded/locked if the user had it playing
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const handleVisibility = () => {
      if (document.hidden && isPlaying) {
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isPlaying]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    audioEl.volume = volume;
    audioEl.muted = isMuted || volume === 0;
  }, [volume, isMuted]);

  const playTrack = () => {
    if (!audioRef.current) return;
    audioRef.current.play();
    setIsPlaying(true);
  };

  const pauseTrack = () => {
    if (!audioRef.current) return;
    audioRef.current.pause();
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (isPlaying) pauseTrack();
    else playTrack();
  };

  const playNext = () => {
    if (!audioFiles?.length) return;
    if (trackIndex < audioFiles.length - 1) {
      setTrackIndex((prev) => prev + 1);
      setIsPlaying(true);
    } else {
      // At end of playlist: stop instead of wrapping
      setIsPlaying(false);
    }
  };

  const playPrev = () => {
    if (!audioFiles?.length) return;
    if (trackIndex > 0) {
      setTrackIndex((prev) => prev - 1);
      setIsPlaying(true);
    } else {
      // At start of playlist: stay at 0
      setTrackIndex(0);
      setIsPlaying(true);
    }
  };

  const rewindAudio = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
    }
  };

  const fastForwardAudio = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.min(
        audioRef.current.duration || (audioRef.current.currentTime + 5),
        audioRef.current.currentTime + 5
      );
    }
  };

  const changeVolume = (newVolume) => {
    const vol = Math.max(0, Math.min(1, newVolume));
    setVolume(vol);
    if (audioRef.current) {
      audioRef.current.volume = vol;
      audioRef.current.muted = vol === 0;
    }
    setIsMuted(vol === 0);
  };

  const handleEnded = () => {
    if (!audioFiles?.length) return;
    if (trackIndex < audioFiles.length - 1) {
      playNext();
    } else {
      setIsPlaying(false);
    }
  };

  // Media Session API so OS lock-screen controls map to our handlers and playback is kept active
  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const title = formatAudioTitle(audioFiles[trackIndex] || '');
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title });
    } catch (e) {
      // ignore metadata errors
    }
    navigator.mediaSession.setActionHandler?.('play', playTrack);
    navigator.mediaSession.setActionHandler?.('pause', pauseTrack);
    navigator.mediaSession.setActionHandler?.('previoustrack', playPrev);
    navigator.mediaSession.setActionHandler?.('nexttrack', playNext);
  }, [audioFiles, trackIndex, playNext, playPrev, playTrack, pauseTrack]);

  const audioControls = {
    audioFiles,
    trackIndex,
    setTrackIndex,
    isPlaying,
    setIsPlaying,
    isMuted,
    setIsMuted,
    volume,
    changeVolume,
    togglePlay,
    playNext,
    playPrev,
    rewindAudio,
    fastForwardAudio,
  };

  return (
    <div className="sun-god-app">
      {!!appTitle && <div className="app-title">{appTitle}</div>}
      <div
        className="main-content-wrapper"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {/* Left and right clickable overlays for navigation */}
        <div
          className="side-nav-overlay left"
          onClick={goLeft}
          aria-label="Previous Page"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '8vw',
            height: '100vh',
            zIndex: 100,
            cursor: 'pointer',
            background: 'transparent',
          }}
        />
        <div
          className="side-nav-overlay right"
          onClick={goRight}
          aria-label="Next Page"
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            width: '8vw',
            height: '100vh',
            zIndex: 100,
            cursor: 'pointer',
            background: 'transparent',
          }}
        />
        <AnimatedRoutes
          currentIndex={safeIndex}
          direction={slideDir}
          audioControls={audioControls}
          pauseAudio={pauseTrack}
          assets={assets}
          descriptionText={descriptionText}
        />
      </div>
      <audio ref={audioRef} onEnded={handleEnded} />
    </div>
  );
}

function AnimatedRoutes({ currentIndex, direction, audioControls, pauseAudio, assets, descriptionText }) {
  const [displayIndex, setDisplayIndex] = useState(currentIndex);
  const [fadeClass, setFadeClass] = useState('fade-in');
  const prevIndex = useRef(currentIndex);

  useEffect(() => {
    if (currentIndex !== prevIndex.current) {
      setFadeClass('fade-out');
      setTimeout(() => {
        setDisplayIndex(currentIndex);
        setFadeClass('fade-in');
        prevIndex.current = currentIndex;
      }, 400); // match fade CSS duration
    }
  }, [currentIndex]);

  const isVideo = displayIndex === 1;

  return (
    <div className={`content-section ${fadeClass}`}>
      {isVideo ? (
        <VideoPage pauseAudio={pauseAudio} videoSrc={assets?.videos?.[0]} descriptionText={descriptionText} />
      ) : (
        <GalleryPage audioControls={audioControls} slideshowImages={assets?.images || []} />
      )}
    </div>
  );
}

function VideoPage({ pauseAudio, videoSrc, descriptionText }) {
  return (
    <div className="gallery-box" style={{alignItems: 'center'}}>
      <div className="video-player-container">
        {!!videoSrc ? (
          <div className="gallery-item slideshow-size slideshow-stack" style={{display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'black'}}>
            <video
              width="100%"
              height="100%"
              controls
              style={{objectFit: 'cover', borderRadius: '0', background: 'black'}}
              onPlay={pauseAudio}
            >
              <source src={videoSrc} type="video/mp4" />
              Your browser does not support the video tag.
            </video>
          </div>
        ) : (
          <div
            className="gallery-item slideshow-size slideshow-stack slideshow-placeholder"
            aria-hidden="true"
          >
          </div>
        )}
      </div>
      <div className="player-info-wrapper">
        <div className="description-box" style={{color: '#fff', whiteSpace: 'pre-wrap'}}>{descriptionText}</div>
      </div>
    </div>
  );
}


function GalleryPage({ audioControls, slideshowImages }) {
  const {
    audioFiles = [],
    trackIndex,
    setTrackIndex,
    isPlaying,
    setIsPlaying,
    volume,
    changeVolume,
    togglePlay,
    playNext,
    playPrev,
    rewindAudio,
    fastForwardAudio,
  } = audioControls || {};

  const images = Array.isArray(slideshowImages) ? slideshowImages : [];
  const [current, setCurrent] = useState(0);
  const [prev, setPrev] = useState(null);
  const [crossfadePhase, setCrossfadePhase] = useState('idle');
  const fadeTimeoutRef = useRef(null);

  useEffect(() => {
    setCurrent(0);
    setPrev(null);
    setCrossfadePhase('idle');
    if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
  }, [images.length]);

  const advanceImage = useCallback(() => {
    if (images.length < 2) return;
    if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
    setCurrent((prevIdx) => {
      const nextIdx = (prevIdx + 1) % images.length;
      setPrev(prevIdx);
      setCrossfadePhase('animating');
      fadeTimeoutRef.current = setTimeout(() => {
        setCrossfadePhase('idle');
        setPrev(null);
      }, 900);
      return nextIdx;
    });
  }, [images.length]);

  const [showVolumeBar, setShowVolumeBar] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const playlistBtnRef = useRef(null);
  const playlistMenuRef = useRef(null);

  const toggleVolumeBar = () => {
    setShowVolumeBar((v) => !v);
  };

  useEffect(() => {
    if (images.length < 2) return;
    const interval = setInterval(advanceImage, 14000);
    return () => clearInterval(interval);
  }, [images.length, advanceImage]);

  useEffect(() => {
    return () => {
      if (fadeTimeoutRef.current) clearTimeout(fadeTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showPlaylist) return;
    function handleClick(e) {
      if (playlistBtnRef.current && playlistBtnRef.current.contains(e.target)) return;
      if (playlistMenuRef.current && playlistMenuRef.current.contains(e.target)) return;
      setShowPlaylist(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showPlaylist]);

  return (
    <div className="gallery-box" style={{ alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
        {images.length > 0 ? (
          <div
            className="gallery-item slideshow-size slideshow-stack"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: images.length > 1 ? 'pointer' : 'default',
            }}
            onClick={advanceImage}
          >
            {prev !== null && (
              <img
                key={`prev-${prev}-${current}`}
                src={images[prev]}
                alt={`Gallery ${prev + 1}`}
                className={`slide-img ${crossfadePhase === 'animating' ? 'fading-out' : 'idle-hidden'}`}
              />
            )}
            <img
              key={`current-${current}`}
              src={images[Math.min(current, images.length - 1)]}
              alt={`Gallery ${current + 1}`}
              className={`slide-img ${crossfadePhase === 'animating' ? 'fading-in' : 'active'}`}
            />

            
          </div>
        ) : null}
      </div>

      {audioFiles.length > 0 && (
        <div className="player-info-wrapper">
          <div className="song-info">{formatAudioTitle(audioFiles[trackIndex] || '')}</div>
          <div className="player-controls">
            <div style={{ position: 'relative', display: 'inline-block' }} ref={playlistBtnRef}>
              <button aria-label="menu" className="player-btn" onClick={() => setShowPlaylist((v) => !v)}>
                <img src="/assets/Buttons/Audio Player/Playlist.png" alt="Playlist" />
              </button>
              {showPlaylist && createPortal(
                <div className="playlist-menu anchored" ref={playlistMenuRef}>
                  {audioFiles.map((file, idx) => {
                    const name = formatAudioTitle(file);
                    const isActive = idx === trackIndex;
                    return (
                      <button
                        key={file}
                        className={`playlist-item${isActive ? ' is-active' : ''}`}
                        onClick={() => {
                          setTrackIndex(idx);
                          setIsPlaying(true);
                          setShowPlaylist(false);
                        }}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>,
                document.body
              )}
            </div>
            <button aria-label="first" className="player-btn" onClick={rewindAudio}>
              <img src="/assets/Buttons/Audio Player/Rewind.png" alt="Rewind" style={{ width: '24px', height: '24px' }} />
            </button>
            <button aria-label="prev" className="player-btn" onClick={playPrev}>
              <img src="/assets/Buttons/Audio Player/Previous.png" alt="Previous" style={{ width: '24px', height: '24px' }} />
            </button>
            <button aria-label="play" className="player-btn" onClick={togglePlay}>
              <img
                src={isPlaying ? '/assets/Buttons/Audio Player/Pause.png' : '/assets/Buttons/Audio Player/Play.png'}
                alt={isPlaying ? 'Pause' : 'Play'}
                style={{ width: '24px', height: '24px' }}
              />
            </button>
            <button aria-label="next" className="player-btn" onClick={playNext}>
              <img src="/assets/Buttons/Audio Player/Next.png" alt="Next" style={{ width: '24px', height: '24px' }} />
            </button>
            <button aria-label="last" className="player-btn" onClick={fastForwardAudio}>
              <img src="/assets/Buttons/Audio Player/Fast Forward.png" alt="Fast Forward" style={{ width: '24px', height: '24px' }} />
            </button>
            <div className="volume-control">
              <button aria-label="volume" className="player-btn" onClick={toggleVolumeBar}>
                <img src="/assets/Buttons/Audio Player/volume.png" alt="Volume" style={{ width: '18px', height: '18px' }} />
                <div
                  className={`volume-fader${showVolumeBar ? ' is-open' : ''}`}
                  style={{ '--vol': volume }}
                  aria-hidden={!showVolumeBar}
                >
                  <input
                    className="volume-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={volume}
                    onChange={(e) => changeVolume(parseFloat(e.target.value))}
                    onMouseDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    aria-label="Volume"
                  />
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
