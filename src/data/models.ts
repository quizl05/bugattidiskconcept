export type WheelModel = {
  id: string
  name: string
  year: number
  /** 3/4 thumbnail, used in the model picker and while the glb loads */
  image: string
  /** Draco-compressed glb for the 3D viewer */
  model: string
  /** fictional but plausible */
  specs: {
    /** inches */
    diameter: number
    /** kg per wheel */
    weight: number
    material: string
    spokes: string
    finish: string
  }
}

const wheel = (
  id: string,
  name: string,
  year: number,
  specs: WheelModel['specs'],
): WheelModel => ({ id, name, year, image: `/wheels/${id}-34.webp`, model: `/models/${id}.glb`, specs })

export const models: WheelModel[] = [
  wheel('chiron', 'Chiron', 2016, { diameter: 20, weight: 10.4, material: 'Forged aluminium', spokes: '6 branching Y-spokes', finish: 'gloss black' }),
  wheel('veyron', 'Veyron', 2005, { diameter: 20, weight: 11.2, material: 'Cast aluminium', spokes: '10 split V-spokes (mesh)', finish: 'gloss black, polished lip' }),
  wheel('divo', 'Divo', 2018, { diameter: 21, weight: 9.6, material: 'Forged magnesium', spokes: '10 angular spokes', finish: 'two-tone navy / machined' }),
  wheel('bolide', 'Bolide', 2020, { diameter: 20, weight: 8.1, material: 'Forged magnesium, carbon aero covers', spokes: '10 twin thin spokes, centre-lock', finish: 'light silver' }),
  wheel('mistral', 'Mistral', 2022, { diameter: 21, weight: 10.1, material: 'Forged aluminium', spokes: '5 swept turbine spokes', finish: 'copper / black' }),
  wheel('tourbillon', 'Tourbillon', 2024, { diameter: 22, weight: 9.2, material: 'Forged aluminium, titanium hardware', spokes: '5 open star spokes', finish: 'polished silver / graphite' }),
]
