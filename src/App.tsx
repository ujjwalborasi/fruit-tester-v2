import { useEffect, useRef, useState } from 'react'
import './App.css'

const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
type Screen = 'choose-source' | 'camera' | 'preview' | 'analyzing' | 'results' | 'error'
type AnalysisResult = { fruit: string; quality: string; confidence: number }

function Icon({ name }: { name: 'upload' | 'camera' | 'arrow' | 'leaf' }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'upload' && <><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5" /></>}
    {name === 'camera' && <><path d="M8 6 10 3h4l2 3h5v14H3V6Z" /><circle cx="12" cy="13" r="4" /></>}
    {name === 'arrow' && <path d="M4 12h16m-6-6 6 6-6 6" />}
    {name === 'leaf' && <><path d="M20 3C7 2 2 8 5 15s16 5 15-12ZM4 21 15 10" /></>}
  </svg>
}

function App() {
  const [screen, setScreen] = useState<Screen>('choose-source')
  const [selectedImage, setSelectedImage] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [dragging, setDragging] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [grid, setGrid] = useState(false)
  const [captured, setCaptured] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  function selectImage(image: Blob) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024) {
      setErrorMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.')
      setScreen('error')
      return
    }
    setSelectedImage(image)
    setPreviewUrl(URL.createObjectURL(image))
    setScreen('preview')
  }

  function reset() {
    setSelectedImage(null)
    setPreviewUrl(null)
    setResult(null)
    setScreen('choose-source')
  }

  async function analyzeImage() {
    if (!selectedImage) return
    setResult(null)
    setScreen('analyzing')
    const formData = new FormData()
    formData.append('image', selectedImage, 'image.jpg')
    try {
      const response = await fetch(`${API_URL}/api/analyze`, { method: 'POST', body: formData })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(typeof body.detail === 'string' ? body.detail : `Analysis failed (${response.status}). Please try again.`)
      }
      setResult(await response.json())
      setScreen('results')
    } catch (error) {
      setErrorMessage(error instanceof TypeError ? 'We could not reach the analyzer. Check your connection and make sure the backend is running.' : error instanceof Error ? error.message : 'Analysis failed. Please try again.')
      setScreen('error')
    }
  }

  function captureImage() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      if (blob) { setCaptured(true); selectImage(blob) }
      else { setErrorMessage('Could not capture this photo. Please try again.'); setScreen('error') }
    }, 'image/jpeg', 0.9)
  }

  useEffect(() => {
    if (screen !== 'camera') return
    let stream: MediaStream | null = null
    let cancelled = false
    async function startCamera() {
      try {
        const acquired = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
        if (cancelled) { acquired.getTracks().forEach(track => track.stop()); return }
        stream = acquired
        if (videoRef.current) videoRef.current.srcObject = stream
      } catch {
        if (!cancelled) { setErrorMessage('Camera unavailable. Allow camera access in your browser or upload a photo instead.'); setScreen('error') }
      }
    }
    void startCamera()
    return () => { cancelled = true; stream?.getTracks().forEach(track => track.stop()) }
  }, [screen, facing])

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }) }, [screen])

  function openCamera() {
    setCameraReady(false)
    setScreen('camera')
  }

  const gallery = ['preview', 'analyzing', 'results'].includes(screen)
  const titles: Record<Screen, string> = { 'choose-source': 'FruitTester', camera: 'Camera', preview: 'Photo', analyzing: 'Analyzing', results: 'Result', error: 'Unable to analyze' }

  return <main className={`app ${screen === 'camera' ? 'camera-app' : ''} ${gallery ? 'gallery-app' : ''}`}>
    {gallery && previewUrl && <div className="photo-backdrop" aria-hidden="true"><img src={previewUrl} alt="" /></div>}
    <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload fruit photo" onChange={event => { const file = event.target.files?.[0]; if (file) { setCaptured(false); selectImage(file) } event.target.value = '' }} />

    {screen === 'choose-source' && <section className="home-panel">
      <span className="app-icon"><Icon name="leaf" /></span>
      <h1 ref={headingRef} tabIndex={-1}>FruitTester</h1>
      <p className="supported-fruits">Apple · Banana · Orange</p>
      <div className="source-actions">
        <button className="button primary" onClick={openCamera}><Icon name="camera" /> Camera</button>
        <button className={`button secondary ${dragging ? 'dragging' : ''}`} onClick={() => fileRef.current?.click()} onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file) { setCaptured(false); selectImage(file) } }}><Icon name="upload" /> Upload photo</button>
      </div>
      <p className="file-note">JPG, PNG, WebP · Up to 5 MB</p>
    </section>}

    {screen === 'camera' && <section className="camera-shell" aria-label="Camera">
      <header className="camera-toolbar"><button className="text-button" onClick={reset}>Cancel</button><h1 ref={headingRef} tabIndex={-1}>Camera</h1><button className={`icon-button grid-button ${grid ? 'selected' : ''}`} aria-label="Toggle camera grid" aria-pressed={grid} onClick={() => setGrid(!grid)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></svg></button></header>
      <div className="viewfinder"><video className={facing === 'user' ? 'mirrored' : ''} autoPlay muted playsInline ref={videoRef} onLoadedData={() => setCameraReady(true)} />{grid && <div className="camera-grid" aria-hidden="true" />}{!cameraReady && <div className="camera-loading" role="status"><span className="spinner" />Opening camera</div>}</div>
      <canvas ref={canvasRef} hidden />
      <div className="camera-controls"><span className="camera-mode">PHOTO</span><div className="shutter-row"><button className="icon-button library-button" aria-label="Upload a photo" onClick={() => fileRef.current?.click()}><Icon name="upload" /></button><button className="shutter" disabled={!cameraReady} aria-label="Capture photo" onClick={captureImage}><span /></button><button className="icon-button flip-button" disabled={!cameraReady} aria-label="Switch front and rear camera" onClick={() => { setCameraReady(false); setFacing(facing === 'environment' ? 'user' : 'environment') }}><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5M4 16a8 8 0 0 0 14 2l3-3m0 5v-5h-5" /></svg></button></div></div>
    </section>}

    {gallery && <section className="gallery-shell" aria-busy={screen === 'analyzing'}>
      <header className="gallery-toolbar"><button className="text-button" disabled={screen === 'analyzing'} onClick={reset}>Done</button><h1 ref={headingRef} tabIndex={-1}>{titles[screen]}</h1><span className="toolbar-spacer" /></header>
      <div className="photo-stage">{previewUrl && <img className="gallery-photo" src={previewUrl} alt="Selected fruit" />}{screen === 'analyzing' && <div className="analysis-overlay" role="status"><span className="spinner" /><span>Analyzing…</span></div>}</div>
      <div className="gallery-bottom">
        {screen === 'preview' && <div className="preview-actions"><button className="button glass" onClick={captured ? openCamera : () => fileRef.current?.click()}>{captured ? 'Retake' : 'Change photo'}</button><button className="button white" onClick={() => void analyzeImage()}>Analyze <Icon name="arrow" /></button></div>}
        {screen === 'analyzing' && <p className="analyzing-label">Checking fruit freshness</p>}
        {screen === 'results' && result && <div className="result-panel"><div className="result-summary"><div><span className="result-label">PREDICTION</span><h2>{result.fruit}</h2></div><span className={`quality ${result.quality === 'fresh' ? 'fresh' : 'rotten'}`}>{result.quality}</span></div><div className="confidence"><span>Confidence</span><strong>{(result.confidence * 100).toFixed(1)}%</strong></div><progress aria-label="Model confidence" value={result.confidence} max={1} /><p className="result-note">Visual prediction only. Not a food safety assessment.</p><button className="button white" onClick={reset}>New photo</button></div>}
      </div>
    </section>}

    {screen === 'error' && <section className="home-panel error-panel"><h1 ref={headingRef} tabIndex={-1}>Unable to analyze</h1><p role="alert">{errorMessage}</p><button className="button primary" onClick={reset}>Try again</button></section>}
  </main>
}

export default App