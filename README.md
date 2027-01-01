# AuraHouse

A responsive architecture and home-construction website with a curved, glassy video landing, a scroll-controlled construction film, an editorial architecture feature, an eight-project swipeable gallery, sample build progress, and a working Flask enquiry form.

## Run locally

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000). The enquiry form validates and saves submissions to `data/inquiries.json` (excluded from Git). Replace the sample project and progress data in `data/projects.json` and `data/progress.json` with real content before launch.

The supplied house thumbnail is optimized locally as WebP. Scrolling through the expanded, full-screen hero automatically scrubs the 30-fps WebP sprite-sheet film on a canvas; scrolling back up rewinds it. The current 17.8-second film is stored at `static/media/house-animation.mp4`, with scroll frames described by `static/media/house-frames/manifest.json`. A compact completion percentage follows scroll progress in a lower-right pill; the navigation hides while the film is pinned and slides back after it passes. Only nearby sprite sheets are decoded and retained, redundant frame draws are skipped, and sheets load on demand. At completion, the final video frame fades in; scrolling back into the section resumes the film in reverse. Reduced-motion users can use native video controls. Other architectural photos and fonts load from Unsplash and Google Fonts; below-fold photos use responsive CDN sizes, lazy loading, and asynchronous decoding. The project portfolio supports touch swipes, mouse drag, keyboard arrows, and arrow/dot controls. Scroll work is batched with `requestAnimationFrame`, and geometry is measured before visual updates. Construction progress and project examples are illustrative sample data.
