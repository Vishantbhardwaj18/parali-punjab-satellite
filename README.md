# PARALI-Sat — 3U CubeSat Mission Simulator & Burn-Scar Workbench

<p align="center">
  <img src="src/assets/images/parali_sat_hero_orbit_1797963188078.jpg" alt="PARALI-Sat 3U CubeSat in 500 km Sun-synchronous orbit above the agricultural plains of Punjab, India" width="100%" />
</p>

**PARALI-Sat** is a Phase-A 3U CubeSat mission design study and interactive engineering workbench answering one operational question for district agriculture and pollution-control officers in **Sangrur, Punjab**:

> *Which fields in Sangrur district have burned since the last look, and how many hectares per village—delivered as a dated map within 24 hours of imaging?*

**Program:** India Space Lab — Cansat & Cubesat Project (Winter Internship 2026–27)  
**Author:** Vishant Bhardwaj  
**Live App:** [https://vishantbhardwaj18.github.io/parali-punjab-satellite/](https://vishantbhardwaj18.github.io/parali-punjab-satellite/)  
**Institute:** SRM Institute of Science and Technology, Delhi-NCR Campus  
**Mission Window:** 15 October – 30 November 2026 (47-day burning season)  
**Orbit:** Circular 500 km Sun-synchronous orbit (SSO), inclination $97.4^\circ$, 10:30 LTDN

---

## Table of Contents

1. [Mission Visual Showcase](#mission-visual-showcase)
2. [Key Baseline Results](#key-baseline-results)
3. [Interactive Application Modules](#interactive-application-modules)
4. [Mission Logic & System Architecture](#mission-logic--system-architecture)
5. [Mathematical Model & Engineering Formulas](#mathematical-model--engineering-formulas)
   - [6.1 Circular Orbit & $J_2$ Precession](#61-circular-orbit--j_2-precession)
   - [6.2 Cylindrical Eclipse & $\beta$-Angle Geometry](#62-cylindrical-eclipse--beta-angle-geometry)
   - [6.3 Power Budget & Battery Depth-of-Discharge](#63-power-budget--battery-depth-of-discharge)
   - [6.4 Data Budget & Ground-Station Downlink](#64-data-budget--ground-station-downlink)
   - [6.5 Off-Nadir Access Corridor & Revisit Cadence](#65-off-nadir-access-corridor--revisit-cadence)
   - [6.6 Camera Sharpness, Motion Blur & S-Band Link](#66-camera-sharpness-motion-blur--s-band-link)
   - [6.7 Two-Date Burn-Scar Detection Rule & Metrics](#67-two-date-burn-scar-detection-rule--metrics)
6. [Simulation Results Summary](#simulation-results-summary)
7. [Requirements Verification Matrix (R1–R8)](#requirements-verification-matrix-r1r8)
8. [Comparison with Existing Approaches](#comparison-with-existing-approaches)
9. [Honest Limitations & Roadmap](#honest-limitations--roadmap)
10. [Project Structure](#project-structure)
11. [Getting Started & Testing](#getting-started--testing)
12. [References](#references)

---

## Mission Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="src/assets/images/punjab_stubble_aerial_1797963188086.jpg" alt="Nadir Earth observation view of Punjab farmland showing golden paddy stubble, green plots, dark burn scars, and wet ploughed soil" width="100%" /><br/>
      <sub><strong>Agricultural Target Scene:</strong> Patchwork of 1–4 ha Punjab fields comparing dry paddy stubble (NIR ~0.30), burn scars (NIR 0.08–0.16), and wet soil look-alikes.</sub>
    </td>
    <td width="50%" align="center">
      <img src="src/assets/images/cubesat_cutaway_hardware_1797963187721.jpg" alt="Cutaway engineering view of a 3U CubeSat showing 150 mm optical lens, avionics stack, reaction wheels, battery cells, and S-band patch antenna" width="100%" /><br/>
      <sub><strong>3U Spacecraft Integration:</strong> 10 × 10 × 34 cm bus (≤ 6 kg) housing the 150 mm payload optics, 40 Wh Li-Ion pack, ADCS reaction wheels, OBC stack, and S-band patch antenna.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="src/assets/images/multispectral_optics_lab_1797963189618.jpg" alt="Compact 4-band multispectral CubeSat optical camera mounted on a cleanroom optical breadboard" width="100%" /><br/>
      <sub><strong>4-Band Multispectral Payload:</strong> Red, Green, Blue, and NIR camera (<em>f</em> = 150 mm, 5.5 µm pitch, 4096 × 3000 px) delivering 18.3 m GSD over a 75.1 × 55.0 km frame.</sub>
    </td>
    <td width="50%" align="center">
      <img src="src/assets/images/ground_station_dish_1797963188446.jpg" alt="Rooftop S-band parabolic dish antenna and crossed-Yagi UHF mast at a Delhi-NCR university ground station" width="100%" /><br/>
      <sub><strong>Delhi-NCR Ground Segment:</strong> University rooftop station near SRM Delhi-NCR (28.83° N, 77.57° E) with 2.2 GHz S-band parabolic dish and crossed-Yagi UHF mast.</sub>
    </td>
  </tr>
</table>

---

## Key Baseline Results

| Metric | Baseline Value | Notes |
| --- | --- | --- |
| **Orbital Speed / Period / Orbits per Day** | `7.62 km/s` / `94.5 min` / `15.24` | Circular 500 km SSO ($97.4^\circ$) |
| **Longest Eclipse ($\beta = 0^\circ$) / Seasonal Mean** | `35.7 min` / `34.6 min` | $\beta \approx 23^\circ\text{–}24^\circ$ across season |
| **Ground Sampling Distance (GSD) / Frame** | `18.3 m` / `75.1 × 55.0 km` | ~30 pixels per 1-hectare field |
| **Energy Used / +20% Margin / Generated** | `52.0 Wh` / `62.4 Wh` / `209–210.4 Wh` | `3.35×` margin on imaging day |
| **Largest Battery Discharge (Stress Case)** | `2.54 Wh` vs `8.0 Wh` limit | 6.4% of 40 Wh (20% DoD limit) |
| **Payload Data / S-Band Capacity (0° / 10° mask)** | `100 MB` / `360 MB` / `191 MB` | Delivered in `1.6 h` (0°) to `12 h` (10°) |
| **Sangrur Revisit (1 sat, ±25° slew)** | `11 looks` · `4.5 d` mean (`9.0 d` max) | 47-day burning season |
| **Sangrur Revisit (6 sats, ±25° slew)** | `60 looks` · `0.78 d` mean (`1.0 d` max) | Near-daily regional monitoring |
| **Burn-Scar Detection (Synthetic Benchmark)** | `77%` recall · `94%` precision | 2,942 fields across 8 scenes (867 burned) |

---

## Interactive Application Modules

1. **Overview** — Mission hero with 3U CubeSat visual, 6-metric proof strip, visual field guide, traceable Mission Logic chain (`Question → Measurement → Physics → Instrument → Spacecraft`), interactive SVG spacecraft block diagram, mission limits, and comparison table.
2. **Mission Simulator** — Real-time engineering trade-study workbench with scenario presets (`Baseline`, `6-Sat Daily`, `10° GS Mask`, `Stress Case`), target district portability (`Sangrur`, `Bathinda`, `Patiala`, `Karnal`), live readiness ribbon, synchronized **2D Map / 3D Globe** orbital playback, descending ground tracks, off-nadir imaging geometry, 47-day look histogram, 24 h battery discharge curves (nominal/derated/stress), onboard data buffer simulation, pass schedule table, camera trade-off curves, S-band link margin, and seasonal eclipse profile.
3. **3D Orbit Simulation** — Full-viewport Three.js WebGL orbital mission view featuring a procedural Earth globe with real-world coastlines and day/night lighting, Rayleigh atmosphere rim glow, cylindrical eclipse shadow volume, composite multi-part procedural 3U CubeSat models ($N = 1\text{–}6$), nadir-locked 150 mm optical payload cone and ground swath ring, active Delhi-NCR ground-station RF downlink beam, target district beacon, camera presets (**India**, **CubeSat 3U**, **Global SSO**, **Polar**), keyboard shortcuts (`Space` Play/Pause, `H` Hide/Show HUD), and a collapsible control dock.
4. **Burn-Scar Lab** — Interactive synthetic scene workbench generating 2.16 km × 2.16 km field mosaics (NIR Date 1, NIR Date 2, ground-truth burn fraction, detected scar pixels) with tunable NIR-drop threshold ($T_d$), sensor noise ($\sigma$), atmospheric haze ($\Delta h$), registration shift, and multi-look / thermal mitigation toggle. Includes field-size recall analysis, sensitivity decay curves, threshold sweep ($F_1$), and village-level burned-hectare reports.
5. **Engineering Report** — One-day ConOps timeline (15 Oct 2026 IST), visual hardware & ground segment dossier, staged validation roadmap (Stages 0–5), safety/ethics/debris guidelines (IADC 25-year rule, IN-SPACe licensing), complete assumptions log, glossary, and direct PDF report download.

---

## Mission Logic & System Architecture

```text
Question ──► Measurement ──► Physics ──► Instrument ──► Spacecraft
```

| Stage | Definition |
| --- | --- |
| **01. Question** | Which Sangrur fields burned since the last look, and how many hectares per village (within 24 h)? |
| **02. Measurement** | Two-date reflectance change in Red and Near-Infrared (NIR) at $\le 20\text{ m}$ GSD (≥ 3×3 px, 0.3 ha). |
| **03. Physics** | Ash and char absorb strongly in Red/NIR compared to bright golden dry stubble; 10:30 LTDN holds sun angle constant ($35^\circ\text{–}47^\circ$). |
| **04. Instrument** | 4-band camera (R, G, B, NIR), $f = 150\text{ mm}$, $p = 5.5\ \mu\text{m}$, $4096 \times 3000\text{ px}$ → `18.3 m GSD`, `75.1 × 55.0 km` frame, `3 W`, `10 MB/frame`. |
| **05. Spacecraft** | 3U bus ($10 \times 10 \times 34\text{ cm}$, $\le 6\text{ kg}$), 3-axis $\pm 25^\circ$ slew (~233 km reach), `14 W` sunlit avg solar, `40 Wh` battery, `2 Mbit/s` S-band + `9.6 kbit/s` UHF. |

### Spacecraft Power Summary (Table 5.2)

| Subsystem | Operational Role | Power Draw |
| --- | --- | --- |
| **Body-mounted Solar Panels** | Generation during 58.8 min sunlit arc | `20 W` peak · `14 W` sunlit avg (70%) |
| **EPS (Power System)** | MPPT charge control, 3.3 / 5 / 12 V regulation | `0.2 W` always on |
| **Li-Ion Battery Pack** | Eclipse & peak load energy storage | `40 Wh` capacity · `≤ 8 Wh` DoD (20%) |
| **ADCS** | 3-axis pointing ($\pm 25^\circ$ off-nadir) | `1.2 W` always on (dominant load) |
| **4-Band Camera Payload** | R, G, B, NIR imaging (10 frames/day) | `3.0 W` while imaging (`600 s/day`) |
| **OBC & 32 GB Flash** | Scheduling, compression, data buffer | `0.4 W` always on |
| **UHF Transceiver** | Commands & `0.5 MB/day` telemetry (`9.6 kbit/s`) | `0.3 W` listen · `2.0 W` TX |
| **S-Band Radio** | Payload downlink (`2 Mbit/s` at `2.2 GHz`) | `8.0 W` TX |

---

## Mathematical Model & Engineering Formulas

All simulation outputs in `src/simulation/` are computed directly from the closed-form relations and numerical propagators below.

### Constants (From Mission Brief)

$$
R_E = 6{,}371\text{ km}, \quad \mu = GM = 3.986 \times 10^{14}\text{ m}^3\text{s}^{-2}, \quad h = 500\text{ km}, \quad i = 97.4^\circ
$$

$$
R_{\text{eq}} = 6{,}378.137\text{ km}, \quad J_2 = 1.08262668 \times 10^{-3}, \quad \omega_E = 7.2921159 \times 10^{-5}\text{ rad/s}
$$

---

### 6.1 Circular Orbit & $J_2$ Precession

Orbital radius:

$$
r = R_E + h = 6{,}371 + 500 = 6{,}871\text{ km}
$$

Circular orbital velocity, mean motion, period, and orbits per day:

$$
v = \sqrt{\frac{\mu}{r}} = \sqrt{\frac{3.986 \times 10^{14}}{6.871 \times 10^6}} = 7.617\text{ km/s} \approx 7.62\text{ km/s}
$$

$$
n = \sqrt{\frac{\mu}{r^3}}, \qquad T = \frac{2\pi r}{v} = \frac{2\pi}{n} = 5{,}668.1\text{ s} \approx 94.5\text{ min}
$$

$$
N_{\text{orb/day}} = \frac{86{,}400}{T} = 15.243\text{ orbits/day}
$$

Sub-satellite ground-track velocity:

$$
v_g = v \cdot \frac{R_E}{r} = 7{,}617 \times \frac{6{,}371}{6{,}871} = 7{,}062\text{ m/s} \approx 7.06\text{ km/s}
$$

$J_2$ nodal precession rate (confirming Sun-synchronous condition $\dot{\Omega} \approx +0.9856^\circ/\text{day}$):

$$
\dot{\Omega}_{J_2} = -\frac{3}{2}\, n\, J_2 \left(\frac{R_{\text{eq}}}{r}\right)^2 \cos i \approx +0.989^\circ/\text{day}
$$

---

### 6.2 Cylindrical Eclipse & $\beta$-Angle Geometry

Eclipse half-angle ($\beta = 0^\circ$ worst-case cylindrical shadow):

$$
\rho = \arcsin\left(\frac{R_E}{r}\right) = \arcsin\left(\frac{6{,}371}{6{,}871}\right) = 68.0^\circ
$$

Longest eclipse duration and minimum sunlit arc per orbit:

$$
t_{\text{ecl,max}} = \left(\frac{2\rho}{2\pi}\right) T = \frac{136.0^\circ}{360^\circ} \times 5{,}668 = 2{,}142\text{ s} = 35.7\text{ min}
$$

$$
t_{\text{sun}} = T - t_{\text{ecl,max}} = 5{,}668 - 2{,}142 = 3{,}527\text{ s} = 58.8\text{ min}
$$

Numerical cylindrical-shadow test in Earth-Centered Inertial (ECI) coordinates for satellite position $\mathbf{p}$ and Sun unit vector $\hat{\mathbf{s}}$:

$$
\text{inEclipse}(\mathbf{p}, \hat{\mathbf{s}}) \iff (\mathbf{p} \cdot \hat{\mathbf{s}} < 0) \;\land\; \left\|\mathbf{p} - (\mathbf{p} \cdot \hat{\mathbf{s}})\hat{\mathbf{s}}\right\| < R_E
$$

Solar $\beta$-angle between Sun vector $\hat{\mathbf{s}}$ and orbit-plane normal $\hat{\mathbf{h}} = [\sin i \sin\Omega,\ -\sin i \cos\Omega,\ \cos i]^T$:

$$
\beta = \arcsin\left(\left|\hat{\mathbf{h}} \cdot \hat{\mathbf{s}}\right|\right) \approx 23^\circ\text{–}24^\circ \quad (\text{15 Oct – 30 Nov 2026})
$$

---

### 6.3 Power Budget & Battery Depth-of-Discharge

Sunlit average solar generation ($20\text{ W}$ peak $\times\ 70\%$):

$$
P_{\text{gen}} = 0.70 \times 20\text{ W} = 14.0\text{ W}
$$

$$
E_{\text{orbit}} = \frac{P_{\text{gen}} \cdot t_{\text{sun}}}{3{,}600} = \frac{14 \times 3{,}527}{3{,}600} = 13.71\text{ Wh}, \qquad E_{\text{day}} = E_{\text{orbit}} \cdot N_{\text{orb/day}} = 209.1\text{ Wh}
$$

Daily imaging-day energy demand ($P_{\text{base}} = 0.4 + 0.2 + 1.2 + 0.3 = 2.1\text{ W}$):

$$
E_{\text{used}} = \underbrace{2.1 \times 24}_{50.40\text{ Wh (always-on)}} + \underbrace{\frac{3 \times 600}{3{,}600}}_{0.50\text{ Wh (camera)}} + \underbrace{\frac{8 \times 400}{3{,}600}}_{0.89\text{ Wh (S-band TX)}} + \underbrace{\frac{2 \times 417}{3{,}600}}_{0.23\text{ Wh (UHF TX)}} = 52.02\text{ Wh}
$$

With mandatory **20% power margin**:

$$
E_{\text{req}} = 1.20 \times E_{\text{used}} = 62.42\text{ Wh}, \qquad \text{Margin Factor} = \frac{E_{\text{day}}}{E_{\text{req}}} = \frac{209.05}{62.42} = 3.35\times
$$

Battery Depth-of-Discharge (DoD) limit check ($C_{\text{bat}} = 40\text{ Wh}$, max $20\%$ DoD $= 8.0\text{ Wh}$, floor $32.0\text{ Wh}$):

$$
\Delta E_{\text{ecl,nom}} = \frac{2.1 \times 2{,}142}{3{,}600} = 1.25\text{ Wh}\ (3.1\%)
$$

$$
\Delta E_{\text{ecl,worst+20\%}} = 1.20 \times \left(1.25 + \frac{(8 + 2) \times 480}{3{,}600}\right) = 3.10\text{ Wh}\ (7.7\%) \le 8.0\text{ Wh}
$$

---

### 6.4 Data Budget & Ground-Station Downlink

Daily data volume generated (10 compressed frames at `10 MB/frame` + housekeeping telemetry):

$$
D_{\text{payload}} = N_{\text{frames}} \times 10\text{ MB} = 100\text{ MB/day}, \qquad D_{\text{HK}} \approx 0.5\text{ MB/day}
$$

Daily usable link time (brief baseline: 4 passes × 8 min × 75% usable):

$$
t_{\text{link}} = 4 \times 8\text{ min} \times 0.75 = 24\text{ min} = 1{,}440\text{ s/day}
$$

Daily radio capacities and utilization:

$$
C_{\text{S-band}} = 1{,}440\text{ s} \times 2\text{ Mbit/s} = 2{,}880\text{ Mbit} = 360\text{ MB/day} \quad \left(\frac{100}{360} = 27.8\%\right)
$$

$$
C_{\text{UHF}} = 1{,}440\text{ s} \times 9.6\text{ kbit/s} = 13.8\text{ Mbit} = 1.73\text{ MB/day} \quad \left(\frac{0.5}{1.73} = 28.9\%\right)
$$

Transmission times per imaging day:

$$
t_{\text{S-band}} = \frac{100\text{ MB} \times 8}{2\text{ Mbit/s}} = 400\text{ s}, \qquad t_{\text{UHF}} = \frac{0.5\text{ MB} \times 8}{9.6\text{ kbit/s}} = 417\text{ s}
$$

Under a practical **$10^\circ$ elevation mask** (2.8 passes/day, 16.1 min link), S-band capacity reduces to ~`181–191 MB/day` (~`52%` utilization), still clearing all 100 MB within ~12 hours.

---

### 6.5 Off-Nadir Access Corridor & Revisit Cadence

Ground-track spacing between consecutive orbits at latitude $\phi = 30.25^\circ\text{ N}$ (Sangrur):

$$
\Delta \lambda = \frac{360^\circ}{15.24} = 23.6^\circ, \qquad d_{\text{track}} = \Delta \lambda \cdot 111.3\text{ km/deg} \cdot \cos\phi \approx 2{,}270\text{ km}
$$

Cross-track access corridor width (flat-Earth estimate and exact spherical-Earth law of sines):

$$
W_{\text{flat}} = 2\, h \tan\eta_{\max} = 2 \times 500 \tan 25^\circ \approx 466\text{ km}
$$

$$
\theta_c = \arcsin\left(\frac{r}{R_E}\sin\eta_{\max}\right) - \eta_{\max}, \qquad W_{\text{sphere}} = 2\, R_E\, \theta_c \approx 470\text{ km}
$$

First-order geometric revisit estimate:

$$
P_{\text{day}} \approx \frac{W_{\text{flat}}}{d_{\text{track}}} \approx 20\%, \qquad \overline{T}_{\text{revisit}} \approx \frac{1}{P_{\text{day}}} \approx 5\text{ days}
$$

Target access condition enforced at each 15 s simulation step for line-of-sight vector $\mathbf{l} = \mathbf{r}_t - \mathbf{r}_s$:

$$
\eta = \arccos\left(\frac{\mathbf{l} \cdot (-\mathbf{r}_s)}{\|\mathbf{l}\|\|\mathbf{r}_s\|}\right) \le \eta_{\max}, \qquad \varepsilon_{\text{sun}} \ge 30^\circ, \qquad \varepsilon_{\text{sat}} \ge 45^\circ
$$

---

### 6.6 Camera Sharpness, Motion Blur & S-Band Link

Ground Sampling Distance (GSD) and frame footprint ($4096 \times 3000\text{ px}$, $p = 5.5\ \mu\text{m}$, $f = 150\text{ mm}$):

$$
\text{GSD} = \frac{h \cdot p}{f} = \frac{500{,}000 \times 5.5 \times 10^{-6}}{0.150} = 18.33\text{ m}
$$

$$
W_{\text{frame}} = 4096 \times 18.33 = 75.1\text{ km}, \qquad H_{\text{frame}} = 3000 \times 18.33 = 55.0\text{ km}
$$

Pixels per hectare ($100\text{ m} \times 100\text{ m}$) and minimum resolvable $3 \times 3$ scar:

$$
N_{\text{px/ha}} = \frac{10{,}000}{\text{GSD}^2} \approx 29.8 \approx 30\text{ px/ha}, \qquad A_{\min} = 9 \times \text{GSD}^2 \approx 0.30\text{ ha}
$$

Maximum exposure time to keep motion smear below half a pixel ($0.5\,\text{GSD} = 9.17\text{ m}$):

$$
t_{\text{exp,max}} = \frac{0.5\,\text{GSD}}{v_g} = \frac{9.17}{7{,}062} \approx 1.30\text{ ms}
$$

Pointing-knowledge sensitivity ($\delta\theta = 0.1^\circ$):

$$
\Delta x_{\text{geo}} = h \tan(0.1^\circ) \approx 0.87\text{ km} \approx 48\text{ pixels}
$$

Free-Space Path Loss (FSPL) at S-band carrier $f_c = 2.2\text{ GHz}$ ($\lambda = 0.136\text{ m}$) for slant range $d$:

$$
\text{FSPL (dB)} = 20 \log_{10}\left(\frac{4\pi d}{\lambda}\right) = \begin{cases} 153\text{ dB} & d = 500\text{ km (overhead zenith)} \\ 164\text{ dB} & d = 1{,}695\text{ km ($10^\circ$ elevation)} \end{cases}
$$

Slant range for ground elevation angle $\varepsilon$:

$$
d(\varepsilon) = \sqrt{(R_E \sin\varepsilon)^2 + r^2 - R_E^2} - R_E \sin\varepsilon
$$

---

### 6.7 Two-Date Burn-Scar Detection Rule & Metrics

For each pixel comparing consecutive images $(t_1, t_2)$ across Red and Near-Infrared (NIR) reflectances ($\rho$), with threshold $T_d = 0.05$:

$$
\text{flag}(x,y) = \left(\rho_{\text{NIR},2} - \rho_{\text{NIR},1} < -T_d\right) \;\land\; \left(\rho_{\text{NIR},2} < 0.20\right) \;\land\; \left(\rho_{\text{Red},2} - \rho_{\text{Red},1} < -0.06\right)
$$

Field-level classification over pure pixels ($\ge 75\%$ inside field boundary $f$) and village burned-area aggregation:

$$
\text{burned}[f] = \mathbb{I}\!\left(\frac{1}{|P_f|}\sum_{p \in P_f} \text{flag}(p) \ge 0.5\right), \qquad A_{\text{village}} = \sum_{f \in \text{burned}} N_{\text{flagged},f} \cdot \frac{\text{GSD}^2}{10{,}000}\ [\text{ha}]
$$

Validation metrics:

$$
\text{Recall} = \frac{\text{TP}}{\text{TP} + \text{FN}}, \qquad \text{Precision} = \frac{\text{TP}}{\text{TP} + \text{FP}}, \qquad F_1 = \frac{2 \cdot \text{Precision} \cdot \text{Recall}}{\text{Precision} + \text{Recall}}
$$

---

## Simulation Results Summary

### Constellation Revisit Matrix (Table 8.2 — 47 Days over Sangrur)

| Slew Limit ($\eta_{\max}$) | 1 Satellite | 2 Satellites | 3 Satellites | 6 Satellites |
| --- | --- | --- | --- | --- |
| **$\pm 10^\circ$** | 4 looks · 12.3 d (max 29.0 d) | 8 looks · 5.6 d (max 27.0 d) | 10 looks · 4.9 d (max 7.0 d) | 21 looks · 2.2 d (max 3.0 d) |
| **$\pm 25^\circ$ (Baseline)** | **11 looks · 4.5 d (max 9.0 d)** | 21 looks · 2.3 d (max 7.0 d) | 31 looks · 1.5 d (max 3.0 d) | **60 looks · 0.8 d (max 1.0 d)** |
| **$\pm 35^\circ$** | 15 looks · 3.2 d (max 4.0 d) | 29 looks · 1.6 d (max 2.0 d) | 46 looks · 1.0 d (max 2.0 d) | 91 looks · 0.5 d (max 1.0 d) |

### Battery Stress Verification (Table 8.5 — Limit: 8.0 Wh = 20% of 40 Wh)

| Case | Max Discharge | Share of 40 Wh | Result |
| --- | --- | --- | --- |
| Hand calculation (always-on only, $\beta = 0^\circ$) | `1.25 Wh` | `3.1%` | Pass |
| Hand calculation (8-min dual-radio pass in eclipse + 20%) | `3.10 Wh` | `7.7%` | Pass |
| Simulation — nominal 24 h day | `1.49 Wh` | `3.7%` | Pass |
| Simulation — derated (gen $\times 0.8$, load $\times 1.1$, $\eta = 0.9$) | `1.64 Wh` | `4.1%` | Pass |
| Simulation — stress (both radios TX across all 4 passes) | `2.54 Wh` | `6.4%` | Pass |

---

## Requirements Verification Matrix (R1–R8)

| ID | Requirement | Result | Status |
| --- | --- | --- | --- |
| **R1** | Image Sangrur at least every 5 days avg (15 Oct – 30 Nov) | 1 sat: 4.5 d avg (9 d max); 6 sats: 0.78 d avg (1 d max) | Met (avg); 6 sats for max |
| **R2** | Ground sampling distance $\le 20\text{ m}$ | `18.3 m` GSD | Met |
| **R3** | Sun elevation $\ge 30^\circ$ at imaging time | `35°` to `47°` across season | Met |
| **R4** | Energy generated $\ge 1.2 \times$ energy used (20% margin) | `209 Wh` vs `62.4 Wh` (`3.35×`) | Met |
| **R5** | Battery discharge $\le 8\text{ Wh}$ (20% DoD) in any eclipse | `2.54 Wh` max simulated (stress) | Met |
| **R6** | Daily payload data $\le$ daily S-band downlink capacity | `100 MB` vs `360 MB` (0°) / `191 MB` (10°) | Met |
| **R7** | Image to downlink completion within 24 h | `1.6 h` (brief) to `12 h` (10° mask) | Met |
| **R8** | $\ge 70\%$ recall & $\ge 90\%$ precision on $\ge 1\text{ ha}$ burned fields | `77%` overall recall (`78%` for ≥1 ha), `94%` precision | Met (synthetic) |

---

## Comparison with Existing Approaches

| Approach | Pixel Size | Revisit at Sangrur | User Tasked? | Primary Limit |
| --- | --- | --- | --- | --- |
| **VIIRS / MODIS active fire** | 375 m / 1 km | Several per day | No | Too coarse for single fields; counts flames, not area |
| **Sentinel-2 imagery** | 10 m (VIS/NIR) | ~5 days | No | Fixed schedule; not tasked for one district |
| **Landsat 8/9** | 30 m | 8–16 days | No | Coarser pixels and slower cadence |
| **Drone survey** | Centimetres | On demand | Yes | Small area; requires pilots and airspace clearance |
| **PARALI-Sat (1 satellite)** | **18.3 m** | **4.5 d (max 9 d)** | **Yes** | Revisit gaps; optical sensor blocked by cloud/smoke |
| **PARALI-Sat (6 satellites)** | **18.3 m** | **0.8 d (max 1 d)** | **Yes** | Higher cost & ground-station load; cloud limit remains |

---

## Honest Limitations & Roadmap

1. **No daily coverage with one satellite** — Ground tracks drift `5.7°/day`, leaving gaps up to 9 days where scars may be ploughed under. *Fix:* 6-satellite phased constellation (`0.78 d` mean gap, `1.0 d` max).
2. **Optical NIR blocked by cloud, thick smoke, or night** — Heavy haze between looks collapses recall from `90%` to `22%`. *Fix:* Onboard cloud screening + SWIR/thermal or SAR payload on a larger bus.
3. **Wet ploughed soil confusion** — ~`25%` false alarms on wet ploughed look-alike fields. *Fix:* Multi-look persistence confirmation and thermal-infrared band.
4. **Synthetic validation only** — Detection results use assumed reflectances rather than real satellite imagery. *Next stage:* Calibrate thresholds against free Sentinel-2 scenes of Sangrur (2024–26) resampled to `18.3 m`.

---

## Project Structure

```text
├── index.html                         # HTML entry & metadata
├── package.json                       # Dependencies & npm scripts
├── vite.config.ts                     # Vite build & static asset copy config
├── public/assets/                     # Project report PDF & reference prototype
└── src/
    ├── App.tsx                        # 3-zone header, navigation & JSON export
    ├── index.css                      # Tailwind v4 styles, Times New Roman tokens & slider styles
    ├── assets/
    │   ├── media.ts                   # Media registry mapping all mission images
    │   └── images/                    # High-resolution spacecraft, optics, ground station & field imagery
    ├── simulation/
    │   ├── constants.ts               # Mission constants, districts, presets, subsystems & tables
    │   ├── orbital.ts                 # 500 km SSO propagator, eclipse, coverage & pass schedule
    │   ├── budgets.ts                 # Power/battery, data buffer, optics, FSPL link & requirements
    │   ├── detection.ts               # Synthetic Punjab scene generator & burn-scar rule evaluation
    │   └── simulation.test.ts         # Automated unit tests (node:test)
    ├── three/
    │   ├── orbitCoords.ts             # Exact ECEF -> Three.js right-handed coordinate transforms
    │   ├── earthTextures.ts           # Procedural Earth day/night/roughness & solar panel textures
    │   └── buildCubeSat.ts            # Composite 3U CubeSat & Delhi-NCR parabolic dish models
    └── components/
        ├── MissionOverview.tsx        # Hero, proof strip, field guide, block diagram & limits
        ├── MissionSimulator.tsx       # Interactive parameter rail & 2D/3D simulation dashboard
        ├── Orbit3DSimulator.tsx       # Full-viewport & embedded Three.js 3D orbital simulator
        ├── BurnScarLab.tsx            # Synthetic burn-scar detection & sensitivity workbench
        ├── EngineeringReport.tsx      # ConOps timeline, hardware dossier, roadmap & governance
        ├── CanvasCharts.tsx           # High-DPI 2D engineering plots (Times New Roman)
        └── SafeImage.tsx              # Resilient image wrapper with fallback container
```

---

## Getting Started & Testing

### Prerequisites

- **Node.js** 18+ (20+ recommended)
- **npm** 9+

### Installation & Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in a modern browser with WebGL support for the 3D Orbit view.

### Type Checking, Unit Tests & Production Build

```bash
# TypeScript check
npm run lint

# Run physics, budget & detection unit tests
npx tsx --test src/simulation/simulation.test.ts

# Production build
npm run build
npm run preview
```

---

## References

1. India Space Lab, *"Cansat and Cubesat (Project),"* Winter Internship Program 2026–27, project brief, 2026.
2. J. R. Wertz, D. F. Everett, and J. J. Puschell (eds.), *Space Mission Engineering: The New SMAD*, Microcosm Press, 2011.
3. California Polytechnic State University, *CubeSat Design Specification, Rev. 14*, 2022.
4. D. A. Vallado, *Fundamentals of Astrodynamics and Applications*, 4th ed., Microcosm Press, 2013.
5. W. Schroeder, P. Oliva, L. Giglio, and I. A. Csiszar, *"The New VIIRS 375 m active fire detection data product,"* *Remote Sensing of Environment*, vol. 143, 2014.
6. L. Giglio, W. Schroeder, and C. O. Justice, *"The collection 6 MODIS active fire detection algorithm and fire products,"* *Remote Sensing of Environment*, vol. 178, 2016.
7. C. H. Key and N. C. Benson, *"Landscape Assessment: Ground measure of severity, the Composite Burn Index; and remote sensing of severity, the Normalized Burn Ratio,"* USDA Forest Service, RMRS-GTR-164-CD, 2006.
8. C. J. Tucker, *"Red and photographic infrared linear combinations for monitoring vegetation,"* *Remote Sensing of Environment*, vol. 8, 1979.
9. M. Drusch et al., *"Sentinel-2: ESA's optical high-resolution mission for GMES operational services,"* *Remote Sensing of Environment*, vol. 120, 2012.
10. A. Poghosyan and A. Golkar, *"CubeSat evolution: Analyzing CubeSat capabilities for conducting science missions,"* *Progress in Aerospace Sciences*, vol. 88, 2017.
11. Inter-Agency Space Debris Coordination Committee, *IADC Space Debris Mitigation Guidelines*, Rev. 3, 2021.
12. Department of Space, Government of India, *Indian Space Policy 2023*, 2023.
# parali-punjab-satellite
