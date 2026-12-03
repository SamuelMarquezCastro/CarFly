const BOUNDS = {
  north: 51.055,
  south: 50.995,
  east: 4.525,
  west: 4.43,
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max)
}

export function createMockMap(container, onDestinationSelect) {
  container.classList.add('mock-map')
  container.setAttribute('role', 'img')
  container.setAttribute(
    'aria-label',
    'Illustratieve mockkaart van Mechelen, zonder Google Maps-data',
  )
  container.innerHTML = `
    <svg class="mock-map__drawing" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="1440" height="900" fill="#e9eadf" />
      <path d="M75 0h270l-35 190-180 62L0 180zM1090 0h350v230l-190 50-115-110zM0 620l185-80 120 160-85 200H0zM1130 645l140-115 170 95v275h-250z" fill="#d9e8d2" />
      <path d="M-50 610C145 550 150 380 345 365s225 105 360 35 135-225 345-195 240 190 470 105" class="mock-map__river-edge" />
      <path d="M-50 610C145 550 150 380 345 365s225 105 360 35 135-225 345-195 240 190 470 105" class="mock-map__river" />
      <g class="mock-map__streets">
        <path d="M-30 145 1460 430M-20 305 1460 610M-20 790 1450 250M135 0l180 900M420-20l75 940M760-10 650 920M1040-10 915 920M1280-10 1110 920" />
        <path d="M20 490 1390 790M70 75 940 900M330 900 1260 25M-20 720 1430 535M560-20 1380 880" />
      </g>
      <g class="mock-map__main-roads">
        <path d="M-50 220 1450 720M140-20l330 950M965-20 700 920" />
      </g>
      <g class="mock-map__parks">
        <path d="M180 110c65-55 145-18 159 43s-33 113-95 110-117-88-64-153ZM1010 610c58-69 160-54 182 22s-46 126-119 109-106-71-63-131ZM570 105c38-39 96-20 106 23s-35 77-75 63-62-53-31-86Z" />
      </g>
      <g class="mock-map__blocks">
        <path d="m460 208 72 22-18 62-72-22zm99 28 62 20-20 61-61-20zm-214 116 64 18-21 72-64-18zm91 29 66 20-18 61-66-20zm333-81 70 21-20 65-70-21zm98 27 70 20-20 65-70-20zm-337 286 70 21-19 64-70-21zm98 28 70 20-20 64-70-20zm413-160 67 21-20 63-67-21zm-44-367 68 20-18 61-68-20z" />
      </g>
    </svg>
    <div class="mock-map__label mock-map__label--city">Mechelen</div>
    <div class="mock-map__label mock-map__label--square">Grote Markt</div>
    <div class="mock-map__label mock-map__label--station">Station Mechelen</div>
    <div class="mock-map__label mock-map__label--river">Dijle</div>
    <div class="mock-map__pin" aria-hidden="true" hidden><span></span></div>
    <div class="mock-map__badge">Mockkaart · geen Google Maps-requests</div>
  `

  const marker = container.querySelector('.mock-map__pin')

  container.addEventListener('click', (event) => {
    const bounds = container.getBoundingClientRect()
    if (!bounds.width || !bounds.height) {
      return
    }

    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1)
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1)
    onDestinationSelect({
      lat: BOUNDS.north - y * (BOUNDS.north - BOUNDS.south),
      lng: BOUNDS.west + x * (BOUNDS.east - BOUNDS.west),
    })
  })

  return {
    setDestination(destination) {
      if (!destination) {
        marker.hidden = true
        return
      }

      const x = (destination.lng - BOUNDS.west) / (BOUNDS.east - BOUNDS.west)
      const y = (BOUNDS.north - destination.lat) / (BOUNDS.north - BOUNDS.south)
      marker.style.left = `${clamp(x, 0, 1) * 100}%`
      marker.style.top = `${clamp(y, 0, 1) * 100}%`
      marker.hidden = false
    },
  }
}
