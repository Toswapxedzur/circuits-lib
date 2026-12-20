"""The current 6688 picks and the broader set of selected CircuitsLib artwork."""
import json
from pathlib import Path

BUILD = Path('display/build')
WORK = BUILD/'6688/picks'
ART = WORK/'assets/models/parts'
CURRENT = [
    'slowmotor fan rotor spotlight',
    'press vibration tilt probe',
    'ir photodiode mic piezo',
    'tree holder guide adapters',
    'jumper audio wire fiber',
    'snap cover hooks magnet',
    'recording music alarm space',
    'radio amp rgb film20 film100',
]

# A pair of views for the selected lamp and LED. The original rotor and the
# fluorescent propeller are distinct pieces. The optional families stay out.
SERIES = [
    'C_solar_panel B_battery B_battery_cell dynamo_D B_motor D_fan slowmotor fan',
    'D_speaker mic piezo radio recording music alarm space',
    'B_lamp lit_B_lamp A_led lit_A_led rgb spotlight reference_laser large_8',
    'A_switch press vibration tilt reed_B touch_B photo_A ir',
    'C_resistor A_diode photodiode B_transistor_npn B_transistor_pnp B_ic amp B_base_yellow',
    'A_varres_bar A_varres_tee D_varres_clock film20 film100 A_capacitor_small B_capacitor_medium D_capacitor_big',
    'strip4_V strip4_A probe snap jumper audio wire fiber',
    'tree holder guide adapters hooks magnet cover rotor',
]
LABELS = {
    'C_solar_panel':'Solar panel','B_battery':'Battery holder','B_battery_cell':'Battery',
    'dynamo_D':'Hand generator','B_motor':'DC motor','D_fan':'Motor rotor',
    'D_speaker':'Speaker','B_lamp':'Lamp · off','lit_B_lamp':'Lamp · on',
    'A_led':'LED · off','lit_A_led':'LED · on','large_8':'Digit display',
    'reference_laser':'Laser','A_switch':'Slide switch','reed_B':'Reed switch',
    'touch_B':'Touch pad','photo_A':'Photoresistor','C_resistor':'Resistor',
    'A_diode':'Diode','B_transistor_npn':'NPN','B_transistor_pnp':'PNP',
    'B_ic':'IC','B_base_yellow':'Studs and sockets','A_varres_bar':'Slide resistor',
    'A_varres_tee':'T resistor','D_varres_clock':'Rotary resistor',
    'A_capacitor_small':'Small capacitor','B_capacitor_medium':'Medium capacitor',
    'D_capacitor_big':'Large capacitor','strip4_V':'Voltmeter','strip4_A':'Ammeter',
}


def main():
    models = {}
    for line in (WORK/'index.tsv').read_text().splitlines():
        page,_,_,name,label,_ = line.split('\t')
        if page=='vibration':
            if name=='shake_B':
                models['vibration'] = name,'Vibration switch · B'
        else:
            key = name.removeprefix('chosen_')
            models[key] = name,{'snap':'Wire #1','rotor':'Fluorescent rotor'}.get(key,label.split('  ·')[0])
    assert sorted(' '.join(CURRENT).split())==sorted(models)
    assert len(models)==33
    # Each preview numbers its textures independently. Remap recursively,
    # including moving subparts, without changing a pixel of the earlier art.
    atlas = json.loads((WORK/'sprites.json').read_text())
    models['reference_laser'] = 'reference_laser',LABELS['reference_laser']
    for group in ['selection','instruments','dials','crank-laser']:
        source = BUILD/group
        textures = json.loads((source/'sprites.json').read_text())
        folder = source/'assets/models/parts'
        prefix = group.replace('-','')+'_'
        def sprite(name):
            atlas[prefix+name] = textures[name]
            return prefix+name
        def include(key):
            part = json.loads((folder/(key+'.json')).read_text())
            part['id'] = prefix+key
            for box in part.get('elements',[]):
                box['faces'] = {face:sprite(token) for face,token in box['faces'].items()}
            for quad in part.get('quads',[]):
                quad['sprite'] = sprite(quad['sprite'])
            for moving in part.get('movables',[]):
                moving['part'] = include(moving['part'])
            (ART/(part['id']+'.json')).write_text(json.dumps(part))
            return part['id']
        for key,label in LABELS.items():
            if key not in models and (folder/(key+'.json')).exists():
                models[key] = include(key),label
    assert sorted(' '.join(SERIES).split())==sorted(models)
    for name,layout in [('lineup',CURRENT),('series',SERIES)]:
        rows = ['\t'.join('|'.join((k,*models[k])) for k in row.split()) for row in layout]
        (WORK/(name+'.tsv')).write_text('\n'.join(rows))
    (WORK/'sprites.json').write_text(json.dumps(atlas))


if __name__=='__main__':
    main()
