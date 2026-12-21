import type { SpecialtyId } from '../types/study';

export interface DefaultSubareaDef {
  name: string;
  description: string;
  lessonTopics: string[];
}

/**
 * Curated Brazilian medical residency curriculum hierarchy:
 * 5 Grandes Áreas -> Subáreas -> Temas da Aula.
 * Users can also add their own custom subáreas and temas de aula at any time.
 */
export const DEFAULT_MEDICAL_CURRICULUM: Record<SpecialtyId, DefaultSubareaDef[]> = {
  clinica_medica: [
    {
      name: 'Cardiologia',
      description: 'Doença coronariana, insuficiência cardíaca, arritmias e HAS',
      lessonTopics: [
        'Síndrome Coronariana Aguda (IAM)',
        'Hipertensão Arterial Sistêmica',
        'Insuficiência Cardíaca',
        'Arritmias e Fibrilação Atrial',
        'Valvopatias e Endocardite Infecciosa',
      ],
    },
    {
      name: 'Neurologia',
      description: 'Doenças cerebrovasculares, cefaleias, epilepsia e neuroinfecções',
      lessonTopics: [
        'AVC Isquêmico e Hemorrágico',
        'Cefaleias Primárias e Secundárias',
        'Epilepsia e Estado de Mal Epiléptico',
        'Meningites e Encefalites',
        'Síndromes Demenciais e Doença de Parkinson',
      ],
    },
    {
      name: 'Pneumologia',
      description: 'Vias aéreas, pneumonias, derrame pleural e tromboembolismo',
      lessonTopics: [
        'Asma e DPOC',
        'Pneumonias Comunitária e Hospitalar',
        'Derrame Pleural e Critérios de Light',
        'Tromboembolismo Pulmonar (TEP)',
        'Tuberculose Pulmonar',
      ],
    },
    {
      name: 'Nefrologia',
      description: 'Injúria renal, distúrbios hidroeletrolíticos e glomerulopatias',
      lessonTopics: [
        'Injúria Renal Aguda e DRC',
        'Distúrbios do Sódio e do Potássio',
        'Distúrbios Ácido-Básicos',
        'Síndrome Nefrítica e Nefrótica',
      ],
    },
    {
      name: 'Endocrinologia',
      description: 'Diabetes, tireoide, adrenal e metabolismo ósseo',
      lessonTopics: [
        'Diabetes Mellitus e Cetoacidose Diabética',
        'Hipotireoidismo, Hipertireoidismo e Nódulos',
        'Doenças da Adrenal (Cushing e Insuficiência)',
        'Distúrbios do Cálcio e Osteoporose',
      ],
    },
    {
      name: 'Gastroenterologia e Hepatologia',
      description: 'Hemorragia digestiva, cirrose, pancreatite e DII',
      lessonTopics: [
        'Hemorragia Digestiva Alta e Baixa',
        'Cirrose Hepática e Complicações',
        'Hepatites Virais',
        'Doença Inflamatória Intestinal',
      ],
    },
    {
      name: 'Infectologia',
      description: 'Arboviroses, HIV, sepse e antimicrobianos',
      lessonTopics: [
        'Dengue e Arboviroses',
        'HIV/AIDS e Infecções Oportunistas',
        'Sepse e Choque Séptico',
        'Síndromes Febris Agudas e Endemias',
      ],
    },
    {
      name: 'Hematologia',
      description: 'Anemias, coagulopatias e neoplasias hematológicas',
      lessonTopics: [
        'Anemias Carenciais e Hemolíticas',
        'Distúrbios da Hemostasia e Coagulação',
        'Leucemias, Linfomas e Mieloma Múltiplo',
      ],
    },
    {
      name: 'Reumatologia',
      description: 'Colagenoses, artrites e vasculites sistêmicas',
      lessonTopics: [
        'Artrite Reumatoide e Espondiloartrites',
        'Lúpus Eritematoso Sistêmico (LES)',
        'Vasculites Sistêmicas',
        'Gota e Monoartrites Agudas',
      ],
    },
  ],
  cirurgia_geral: [
    {
      name: 'Trauma e ATLS',
      description: 'Atendimento inicial, choque, trauma torácico e abdominal',
      lessonTopics: [
        'Avaliação Inicial (ABCDE) e Vias Aéreas',
        'Choque Hemorrágico e Reposição Volêmica',
        'Trauma Torácico',
        'Trauma Abdominal e Pélvico',
        'Trauma Cranioencefálico (TCE) e Queimaduras',
      ],
    },
    {
      name: 'Abdome Agudo',
      description: 'Inflamatório, obstrutivo, perfurativo, vascular e hemorrágico',
      lessonTopics: [
        'Apendicite Aguda',
        'Colecistite, Coledocolitíase e Colangite',
        'Pancreatite Aguda',
        'Obstrução Intestinal',
        'Diverticulite e Úlcera Perfurada',
      ],
    },
    {
      name: 'Hérnias e Parede Abdominal',
      description: 'Anatomia do canal inguinal, correções e complicações',
      lessonTopics: [
        'Hérnias Inguinais e Femorais',
        'Hérnias Umbilicais e Incisionais',
        'Hérnia Encarcerada e Estrangulada',
      ],
    },
    {
      name: 'Cirurgia do Aparelho Digestivo e Oncologia',
      description: 'Neoplasias de esôfago, estômago, cólon e vias biliares',
      lessonTopics: [
        'Câncer Gástrico e de Esôfago',
        'Câncer Colorretal',
        'Neoplasias de Pâncreas e Vias Biliares',
        'Doença do Refluxo e Megaesôfago',
      ],
    },
    {
      name: 'Pré e Pós-Operatório',
      description: 'Resposta metabólica ao trauma, risco cirúrgico e complicações',
      lessonTopics: [
        'Avaliação Pré-Operatória e Risco Cirúrgico',
        'Febre e Infecção de Sítio Cirúrgico',
        'Cicatrização e Resposta Endócrino-Metabólica',
      ],
    },
    {
      name: 'Urologia e Cirurgia Vascular',
      description: 'Litíase, hiperplasia prostática, aneurismas e isquemia',
      lessonTopics: [
        'Nefrolitíase e Urgências Urológicas',
        'HPB e Câncer de Próstata',
        'Oclusão Arterial Aguda e Aneurisma de Aorta',
      ],
    },
  ],
  ginecologia_obstetricia: [
    {
      name: 'Obstetrícia — Pré-Natal e Parto',
      description: 'Assistência pré-natal, partograma e mecanismos de parto',
      lessonTopics: [
        'Assistência ao Pré-Natal e Exames de Rotina',
        'Trabalho de Parto e Partograma',
        'Vitalidade Fetal e Cardiotocografia',
        'Puerpério Normal e Patológico',
      ],
    },
    {
      name: 'Obstetrícia de Alto Risco',
      description: 'Síndromes hipertensivas, hemorrágicas e diabetes gestacional',
      lessonTopics: [
        'Pré-Eclâmpsia, Eclâmpsia e Síndrome HELLP',
        'Sangramentos da 1ª e 2ª Metade da Gestação',
        'Hemorragia Pós-Parto (HPP)',
        'Diabetes Mellitus Gestacional',
        'Prematuridade e Rotura Prematura de Membranas',
      ],
    },
    {
      name: 'Ginecologia Endócrina e Reprodução',
      description: 'Ciclo menstrual, amenorreias, SOP e climatério',
      lessonTopics: [
        'Ciclo Menstrual e Amenorreias',
        'Síndrome dos Ovários Policísticos (SOP)',
        'Sangramento Uterino Anormal (SUA)',
        'Anticoncepção e Planejamento Familiar',
        'Climatério e Terapia Hormonal',
      ],
    },
    {
      name: 'Oncologia Ginecológica e Mastologia',
      description: 'Rastreamento e neoplasias de mama, colo, endométrio e ovário',
      lessonTopics: [
        'Rastreamento e Câncer de Colo Uterino',
        'Câncer de Mama e Patologias Benignas',
        'Câncer de Endométrio e Ovário',
      ],
    },
    {
      name: 'Infecções Ginecológicas e Uroginecologia',
      description: 'Vulvovaginites, ISTs, DIP e incontinência urinária',
      lessonTopics: [
        'Vulvovaginites e Úlceras Genitais',
        'Doença Inflamatória Pélvica (DIP)',
        'Incontinência Urinária e Prolapsos Genitais',
      ],
    },
  ],
  pediatria: [
    {
      name: 'Neonatologia',
      description: 'Reanimação neonatal, icterícia, desconforto respiratório e infecções',
      lessonTopics: [
        'Reanimação Neonatal (SBP)',
        'Icterícia Neonatal',
        'Desconforto Respiratório do Recém-Nascido',
        'Infecções Congênitas (TORCH e Sífilis)',
        'Triagem Neonatal (Testes do Pezinho, Coraçãozinho)',
      ],
    },
    {
      name: 'Puericultura, Aleitamento e Imunizações',
      description: 'Crescimento, desenvolvimento, vacinas PNI e nutrição',
      lessonTopics: [
        'Aleitamento Materno e Alimentação Complementar',
        'Crescimento e Desenvolvimento Neuropsicomotor',
        'Calendário Vacinal (PNI)',
        'Desnutrição e Obesidade Infantil',
      ],
    },
    {
      name: 'Pneumopediatria',
      description: 'Infecções de vias aéreas, bronquiolite, pneumonia e asma',
      lessonTopics: [
        'IVAS, Otite, Sinusite e Laringite (Crupe)',
        'Bronquiolite Viral Aguda',
        'Pneumonia Adquirida na Comunidade na Infância',
        'Asma na Infância',
      ],
    },
    {
      name: 'Infectopediatria e Doenças Exantemáticas',
      description: 'Exantemas clássicos, meningites e infecções comuns',
      lessonTopics: [
        'Doenças Exantemáticas (Sarampo, Escarlatina, Kawasaki)',
        'Diarreia Aguda e Terapia de Reidratação Oral',
        'Infecção do Trato Urinário na Infância',
      ],
    },
    {
      name: 'Urgências Pediátricas',
      description: 'PALS, convulsão febril, desidratação e acidentes',
      lessonTopics: [
        'Parada Cardiorrespiratória Pediátrica (PALS)',
        'Crise Convulsiva Febril e Meningite',
        'Maus-Tratos e Intoxicações Exógenas',
      ],
    },
  ],
  preventiva: [
    {
      name: 'Epidemiologia e Bioestatística',
      description: 'Indicadores, desenhos de estudo e testes diagnósticos',
      lessonTopics: [
        'Indicadores de Saúde e Transição Epidemiológica',
        'Estudos Epidemiológicos (Coorte, Caso-Controle, Ensaios)',
        'Testes Diagnósticos (Sensibilidade, Especificidade, VPP/VPN)',
        'Medidas de Associação (RR, OR, NNT, Risco Atribuível)',
      ],
    },
    {
      name: 'SUS e Políticas Públicas de Saúde',
      description: 'Leis orgânicas, princípios, financiamento e controle social',
      lessonTopics: [
        'História, Princípios e Diretrizes do SUS (Leis 8.080 e 8.142)',
        'Redes de Atenção e Financiamento do SUS',
        'Níveis de Prevenção (Leavell & Clark e Prevenção Quaternária)',
      ],
    },
    {
      name: 'Atenção Primária e Medicina de Família',
      description: 'Atributos da APS, método clínico centrado na pessoa e ferramentas',
      lessonTopics: [
        'Atributos da Atenção Primária (Starfield)',
        'Método Clínico Centrado na Pessoa e Ferramentas Familiares',
        'Rastreamento de Neoplasias na APS',
      ],
    },
    {
      name: 'Vigilância em Saúde e Saúde do Trabalhador',
      description: 'Notificação compulsória, epidemias, doenças ocupacionais e ética',
      lessonTopics: [
        'Doenças de Notificação Compulsória e Investigação de Surtos',
        'Declaração de Óbito e Atestados Médicos',
        'Saúde do Trabalhador (LER/DORT, Pneumoconioses, Intoxicações)',
        'Ética Médica e Bioética',
      ],
    },
  ],
};
