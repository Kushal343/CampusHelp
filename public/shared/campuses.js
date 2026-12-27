// Approximate landmark centres from © OpenStreetMap contributors, ODbL.
// https://www.openstreetmap.org/copyright
// Each group doubles as a manual check-in area. Other landmarks match individually.
function campus(id, name, groups) {
  const areas = Object.fromEntries(
    Object.entries(groups).map(([label, points]) => [label, Object.keys(points)]),
  );
  const coordinates = Object.assign({}, ...Object.values(groups));
  return {
    id,
    name,
    domain: name.toLowerCase() + '.bits-pilani.ac.in',
    areas,
    coordinates,
    places: Object.keys(coordinates),
  };
}

const cp = [17.542074, 78.575881];
export const campuses = {
  HYD: campus('HYD', 'Hyderabad', {
    'Shopping complex': {
      'Connaught Place': cp,
      Supermarket: cp,
      'Stationery Shop': cp,
      Pharmacy: cp,
    },
    Academics: {
      'Academic Block': [17.544846, 78.571826],
      Library: [17.545733, 78.571425],
      'Lecture Theatre Complex': [17.544649, 78.570991],
      Auditorium: [17.545401, 78.570677],
    },
    Sports: {
      'Student Activity Centre': [17.540818, 78.575281],
      'Tennis Courts': [17.541627, 78.575599],
      'Sports Ground': [17.540984, 78.57635],
    },
    Dining: {
      'Mess 1': [17.542318, 78.573962],
      'Mess 2': [17.54478, 78.575214],
      Cafeteria: [17.542761, 78.574141],
    },
    'Other landmarks': {
      'Main Gate': [17.547176, 78.572535],
      'Medical Centre': [17.541928, 78.576313],
      'Hostel Gate': [17.542784, 78.573798],
      'Gandhi Bhavan': [17.542483, 78.574399],
    },
  }),
  GOA: campus('GOA', 'Goa', {
    'Shopping complex': {
      'Shopping Complex': [15.392, 73.87644],
      'Shetty Mart': [15.39187, 73.87638],
      'Red Chillies': [15.39218, 73.87623],
    },
    Academics: {
      'B-Dome': [15.39268, 73.88029],
      Library: [15.39155, 73.8804],
      'LT-1': [15.39241, 73.88122],
      'LT-2': [15.39271, 73.88114],
      'Institute Cafeteria': [15.39278, 73.88039],
    },
    Sports: {
      'Student Activity Centre': [15.39219, 73.87559],
      'Tennis Courts': [15.39413, 73.8769],
      'Football Ground': [15.3935, 73.8772],
      'Cricket Ground': [15.39294, 73.87637],
    },
    'D Spine': {
      'D-Mess': [15.39288, 73.88424],
      'DLT-6': [15.39259, 73.88248],
      'DLT-10': [15.39205, 73.8818],
    },
    'Other landmarks': {
      'Main Gate': [15.38996, 73.87311],
      'Central Lawns': [15.39072, 73.87821],
      'A-Mess': [15.39145, 73.87774],
      'C-Mess': [15.39043, 73.87897],
      'Guest House': [15.38802, 73.87662],
    },
  }),
  PIL: campus('PIL', 'Pilani', {
    'Shopping complex': {
      'Connaught Place': [28.35646, 75.59139],
      Akshay: [28.35725, 75.59012],
      Pharmacy: [28.35651, 75.59169],
    },
    Academics: {
      'Clock Tower': [28.36404, 75.58694],
      Rotunda: [28.36348, 75.58704],
      Auditorium: [28.36426, 75.58692],
      'FD 2': [28.36398, 75.58808],
      'FD 3': [28.36365, 75.5859],
    },
    Gymkhana: {
      'Gymkhana Grounds': [28.3598, 75.59016],
      'Tennis Courts': [28.36037, 75.59049],
      'All Night Canteen': [28.36038, 75.58942],
    },
    'SAC area': {
      'Student Activity Centre': [28.36075, 75.58518],
      'Malviya Mess': [28.36149, 75.58467],
      'Ram-Budh Mess': [28.36156, 75.58605],
    },
    'Other landmarks': {
      'Main Gate': [28.36541, 75.58879],
      Library: [28.36553, 75.58917],
      'New Academic Block': [28.362, 75.58705],
      'Medical Centre': [28.35772, 75.59015],
      'Gandhi Bhawan': [28.36023, 75.58691],
      'Meera Bhawan': [28.35654, 75.58567],
      'Saraswati Temple': [28.35756, 75.58808],
    },
  }),
};
