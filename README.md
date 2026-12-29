# 🏠 ArchiLens AI — See Your Design in Your Space Before You Build It

**ArchiLens AI** is an AI-powered interior and architecture design assistant:

1. **Describe** your design and area in plain English, for example *"modern living room 12 x 15 ft with a sofa, TV and plants, budget 4 lakh"*.
2. **Point your camera** at the area, or upload a photo.
3. ArchiLens **draws the design onto your space** in real-size perspective: furniture, new wall paint and floor finish.
4. An **AI advisor** gives a 0–100 match score and a verdict (✅ Recommended / ⚠️ Good with changes / ❌ Not recommended). It explains why, suggests improvements and **ranks every style** for your area.

It runs 100% in the browser, with no API keys and no server. Your photos never leave your device.

Course project · **BS Artificial Intelligence** (Semester 5)

---

## ✨ Features

| | Feature | AI / technique |
|---|---|---|
| 💬 | Understands descriptions: area type, style, size (**ft, m, sq ft, marla**), budget (**lakh, k, Rs**), furniture wanted or *not* wanted | Rule-based **Natural Language Understanding** (keyword & entity extraction with regex) |
| 📐 | Auto-arranges real-size furniture for 6 area types (living, bedroom, kitchen, dining, office, garden) | Rule-based **space planning** with collision and fit checks |
| 📷 | Live camera (rear camera on phones), photo upload or a built-in demo room | WebRTC `getUserMedia` |
| 🧊 | Draws furniture **in perspective, to scale**, plus wall repaint and new flooring | **Homography** (perspective transform, solved with Gaussian elimination) |
| 👁️ | Reads the area: brightness, warm/cool tone, visual clutter and main colours | **Sobel** edge detection and **k-means** colour clustering |
| ⚖️ | Verdict with 6 factors: space fit, style vs size, lighting, colour harmony, visual calm, budget | Weighted **expert-system scoring** with explanations |
| 🏆 | Ranks all 7 styles (Modern, Minimalist, Scandinavian, Industrial, Bohemian, Traditional/Desi, Japandi) for *your* space | Re-scores every style |
| 🗺️ | Editable top-down floor plan: drag, rotate or remove furniture. Overlaps are shown in red | Interactive canvas |
| 👁 | "Hold: before" button to compare before and after | |

## 📱 How to use

1. Type your idea, or tap an example, then press **✨ Understand & design**.
2. Press **📷 Camera** and point it at the floor of your room or plot, or use **🖼️ Upload photo**.
3. **Drag the 4 green corners** onto the 4 corners of the floor area. This tells the AI where the floor is and how far away it is.
4. Read the verdict. Try other styles with **Try it**, change the size or budget, and drag furniture on the plan.

> **Camera note:** browsers only allow the camera on **https** sites (GitHub Pages is https) or `localhost`. Inside some preview windows, the camera is blocked. Use **Upload photo** or **Demo room** there.

## 🚀 Run & test

```bash
npx serve .                 # then open http://localhost:3000 (camera works on localhost)
node tests/brain.test.js    # 11 tests: NLU, layout, advisor, homography, k-means
```

## 🌍 Deploy on GitHub Pages (free, with https so the camera works)

1. Create a **public** GitHub repository named `archilens-ai`.
2. Click **Add file → Upload files**, drag in all files and folders, then click **Commit changes**.
3. Go to **Settings → Pages**, set **Source: Deploy from a branch → main → / (root)**, then click **Save**.
4. After about a minute, open `https://<username>.github.io/archilens-ai/` on your phone and allow camera access.

## 📁 Structure

```
archilens-ai/
├── index.html
├── css/styles.css
├── js/designs.js   # furniture (real sizes, rough costs), room types, 7 styles with palettes
├── js/brain.js     # language understanding, space planner, design advisor & style ranking
├── js/vision.js    # homography, k-means, Sobel scene analysis, demo room
├── js/render.js    # perspective (AR) rendering and floor-plan drawing
├── js/app.js       # camera, photo upload, interactions, UI
└── tests/brain.test.js
```

## ⚠️ Limitations (honest notes for the viva)

- The floor is set by the user dragging 4 corners. Full automatic plane detection would need WebXR/ARCore or a depth model.
- Furniture is drawn as simplified 3D blocks, not photo-real models.
- Costs are rough estimates in PKR for comparison only.

## 👩‍💻 Author

**Haya M.Ali** — BS Robotics & Artificial Intelligence, University of Lahore
