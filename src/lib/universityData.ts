// Complete university structure as provided
export const UNIVERSITY_STRUCTURE = {
  "School of Engineering and Technology (SoETEC)": {
    code: "SoETEC",
    departments: {
      "School of Biosystems and Environmental Engineering (SOBEE)": {
        code: "SOBEE",
        programs: [
          "Bachelor of Science (Agricultural and Biosystems Engineering)",
          "Bachelor of Science (Environmental Horticulture & Landscaping Technology)",
          "Bachelor of Science (Land Resource Planning and Management)",
          "Bachelor of Science (Geomatic Engineering)",
          "Bachelor of Science (Geospatial Information Science)",
          "Bachelor of Science (Water and Environmental Engineering)",
          "Bachelor of Science (Water and Environment Management)",
          "Bachelor of Science (Renewable Energy and Environmental Physics)"
        ]
      },
      "School of Civil, Environmental and Geospatial Engineering (SCEGE)": {
        code: "SCEGE",
        programs: [
          "Bachelor of Science (Civil Engineering)",
          "Bachelor of Science (Environmental Science)",
          "Bachelor of Science (Construction Management)",
          "Bachelor of Science (Quantity Survey)",
          "Bachelor of Science (Project Management)"
        ]
      },
      "School of Electrical Electronic and Information Engineering (SEEIE)": {
        code: "SEEIE",
        programs: [
          "Bachelor of Science (Electrical and Electronic Engineering)",
          "Bachelor of Science (Telecommunication and Information Engineering)",
          "Bachelor of Science (Control and Instrumentation)",
          "Bachelor of Science (Electronic and Computer Engineering)",
          "Bachelor of Science (Information Technology)",
          "Bachelor of Science (Computer Technology)"
        ]
      },
      "School of Mechanical, Manufacturing and Material Engineering (SOMMME)": {
        code: "SOMMME",
        programs: [
          "Bachelor of Science (Mechanical Engineering)",
          "Bachelor of Science (Mechatronic Engineering)",
          "Bachelor of Science (Industrial Chemistry)"
        ]
      }
    }
  },
  "School of Health Sciences (SoHES)": {
    code: "SoHES",
    departments: {
      "School of Biomedical Sciences": {
        code: "SBMS",
        programs: [
          "Bachelor of Science (Medical Biochemistry)",
          "Bachelor of Science (Biostatistics)",
          "Bachelor of Science (Biochemistry and Molecular Biology)",
          "Bachelor of Science (Medical Microbiology)",
          "Bachelor of Science (Clinical Medicine)",
          "Bachelor of Science (Medical Laboratory Sciences)",
          "Bachelor of Science (Applied Bioengineering)"
        ]
      },
      "School of Nursing": {
        code: "SNUR",
        programs: ["Bachelor of Science (Nursing)"]
      },
      "School of Medicine": {
        code: "SMED",
        programs: ["Bachelor of Medicine and Bachelor of Surgery (MBChB)"]
      },
      "School of Pharmacy": {
        code: "SPHA",
        programs: ["Bachelor of Pharmacy"]
      },
      "School of Public Health": {
        code: "SPUH",
        programs: [
          "Bachelor of Science (Public Health)",
          "Bachelor of Science (Community Health and Development)",
          "Bachelor of Science (Health Records Management and Information)"
        ]
      }
    }
  },
  "School of Applied Sciences (SOPAS)": {
    code: "SOPAS",
    departments: {
      "School of Computing and Information Technology (SCIT)": {
        code: "SCIT",
        programs: [
          "Bachelor of Science (Computer Science)",
          "Bachelor of Science (Information Technology)",
          "Bachelor of Science (Data Science and Analytics)",
          "Bachelor of Science (Business Information Technology)",
          "Bachelor of Science (Mathematics and Computer Science)",
          "Bachelor of Science (Computer Technology)"
        ]
      },
      "School of Biological Sciences (SBS)": {
        code: "SBS",
        programs: [
          "Bachelor of Science (Biology)",
          "Bachelor of Science (Zoology)",
          "Bachelor of Science (Zoology (Genomic Science))",
          "Bachelor of Science (Botany)",
          "Bachelor of Science (Microbiology)",
          "Bachelor of Science (Biotechnology)"
        ]
      },
      "School of Medical and Physical Sciences (SMPS)": {
        code: "SMPS",
        programs: [
          "Bachelor of Science (Analytical Chemistry)",
          "Bachelor of Science (Food Science and Technology)",
          "Bachelor of Science (Food Science and Nutrition)",
          "Bachelor of Science (Human Nutrition and Dietetics)",
          "Bachelor of Science (Physiotherapy)"
        ]
      }
    }
  },
  "School of Human Resource and Development (SoHRED)": {
    code: "SoHRED",
    departments: {
      "School of Business and Entrepreneurship (SOBE)": {
        code: "SOBE",
        programs: [
          "Bachelor of Commerce",
          "Bachelor of Science (Human Resource Management)",
          "Bachelor of Science (Business Innovation and Technology Management)",
          "Bachelor of Science (Entrepreneurship)",
          "Bachelor of Science (Procurement and Contract Management)",
          "Bachelor of Science (Supply Chain Management)",
          "Bachelor of Science (Business Information Technology)",
          "Bachelor of Science (Strategic Management)",
          "Bachelor of Science (Corporate Communication and Management)",
          "Bachelor of Science (Financial Engineering)"
        ]
      },
      "School of Communication and Development Studies (SCDC)": {
        code: "SCDC",
        programs: [
          "Bachelor of Mass Communication",
          "Bachelor of Development Studies",
          "Bachelor of Science (Community Development and Environment)",
          "Bachelor of Science (Public Management and Development)",
          "Bachelor of Science (Public Administration and Leadership)"
        ]
      }
    }
  },
  "School of Agriculture and Natural Resources (SOANRE)": {
    code: "SOANRE",
    departments: {
      "School of Food Science and Nutritional Sciences (SOFNUS)": {
        code: "SOFNUS",
        programs: [
          "Bachelor of Science (Food Science and Technology)",
          "Bachelor of Science (Food Science and Nutrition)",
          "Bachelor of Science (Nutraceutical Science and Technology)",
          "Bachelor of Science (Agribusiness Economics and Food Industry Management)"
        ]
      },
      "School of Agricultural and Environmental Sciences (SOAES)": {
        code: "SOAES",
        programs: [
          "Bachelor of Science (Agriculture)",
          "Bachelor of Science (Agricultural Economics and Rural Development)",
          "Bachelor of Science (Agricultural and Biosystems Engineering)",
          "Bachelor of Science (Horticulture)",
          "Bachelor of Science (Crop Protection)",
          "Bachelor of Science (Agribusiness Management and Entrepreneurship Development)"
        ]
      },
      "School of Natural Resource and Animal Science (SONRAS)": {
        code: "SONRAS",
        programs: [
          "Bachelor of Science (Animal Health, Production and Processing)",
          "Bachelor of Science (Fisheries and Aquaculture)",
          "Bachelor of Science (Land Resource Planning and Management)"
        ]
      }
    }
  },
  "School of Law": {
    code: "SOL",
    departments: {
      "Department of Law": {
        code: "DOL",
        programs: ["Bachelor of Laws (LLB)"]
      }
    }
  }
};

// Helper to generate program code from name
export function generateProgramCode(name: string): string {
  const words = name.replace(/[()]/g, '').split(' ');
  const significant = words.filter(w => 
    w.length > 2 && 
    !['and', 'the', 'of', 'in', 'for'].includes(w.toLowerCase())
  );
  return significant.slice(0, 3).map(w => w[0].toUpperCase()).join('') || 'PRG';
}
